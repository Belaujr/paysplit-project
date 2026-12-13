import { PrismaClient } from "@prisma/client";
import { ApiError } from "./api";
import { getAvailableBalance, getBalance, postTransaction } from "./ledger";
import { money } from "./money";

export const WALLET_CATEGORIES = ["Savings", "Emergency", "Rent", "Bills", "Education", "Travel", "Investment", "Other"] as const;

type WalletRow = { id: string; name: string; category: string; targetAmount: bigint | null; description: string | null; accountId: string; createdAt: Date };

function view(w: WalletRow, balance: bigint) {
  const target = w.targetAmount;
  return {
    id: w.id, name: w.name, category: w.category, description: w.description, createdAt: w.createdAt,
    balance: money(balance),
    target: target ? money(target) : null,
    // The target is informational only: it never locks funds or changes splits (FR-10).
    progressPercent: target ? Number(((balance * 10_000n) / target > 10_000n ? 10_000n : (balance * 10_000n) / target)) / 100 : null,
    targetReached: target ? balance >= target : null,
  };
}

export async function createWallet(
  prisma: PrismaClient,
  input: { userId: string; name: string; category: string; targetAmount?: bigint | null; description?: string | null }
) {
  return prisma.$transaction(async (tx) => {
    const account = await tx.account.create({ data: { userId: input.userId, type: "WALLET" } });
    const wallet = await tx.wallet.create({
      data: {
        userId: input.userId, accountId: account.id, name: input.name, category: input.category,
        targetAmount: input.targetAmount ?? null, description: input.description ?? null,
      },
    });
    return view(wallet, 0n); // a new wallet always starts at zero
  });
}

export async function listWallets(prisma: PrismaClient, userId: string) {
  const wallets = await prisma.wallet.findMany({ where: { userId, archivedAt: null }, orderBy: { createdAt: "asc" }, include: { rule: true } });
  const sums = await prisma.ledgerEntry.groupBy({
    by: ["accountId"],
    where: { accountId: { in: wallets.map((w) => w.accountId) }, status: "SUCCESS" },
    _sum: { amount: true },
  });
  const byAccount = new Map(sums.map((s) => [s.accountId, s._sum.amount ?? 0n]));
  return wallets.map((w) => ({ ...view(w, byAccount.get(w.accountId) ?? 0n), ruleId: w.rule?.id ?? null }));
}

async function ownedWallet(prisma: PrismaClient, userId: string, id: string) {
  const w = await prisma.wallet.findFirst({ where: { id, userId, archivedAt: null }, include: { rule: true } });
  if (!w) throw new ApiError("Wallet not found.", 404); // same answer for "doesn't exist" and "not yours"
  return w;
}

export async function getWalletDetail(prisma: PrismaClient, userId: string, id: string) {
  const w = await ownedWallet(prisma, userId, id);
  const balance = await getBalance(prisma, w.accountId);

  const entries = await prisma.ledgerEntry.findMany({
    where: { accountId: w.accountId, status: "SUCCESS" },
    include: { transaction: true },
    orderBy: { createdAt: "desc" },
  });
  const sumOf = (type: string, sign: 1 | -1) =>
    entries.filter((e) => e.transaction.type === type && e.amount * BigInt(sign) > 0n).reduce((s, e) => s + e.amount * BigInt(sign), 0n);

  return {
    ...view(w, balance),
    totalAllocated: money(sumOf("WALLET_ALLOCATION", 1)),
    totalMovedToSalary: money(sumOf("WALLET_TO_SALARY", -1)),
    pending: money(0n), // wallet movements settle immediately in v1
    rule: w.rule ? { id: w.rule.id, name: w.rule.name, status: w.rule.status } : null,
    recentActivity: entries.slice(0, 10).map((e) => ({
      reference: e.transaction.reference, type: e.transaction.type, description: e.transaction.description,
      amount: money(e.amount), createdAt: e.createdAt,
    })),
  };
}

export async function updateWallet(
  prisma: PrismaClient,
  userId: string,
  id: string,
  patch: { name?: string; category?: string; targetAmount?: bigint | null; description?: string | null }
) {
  const w = await ownedWallet(prisma, userId, id);
  const updated = await prisma.wallet.update({
    where: { id: w.id },
    data: {
      ...(patch.name !== undefined && { name: patch.name }),
      ...(patch.category !== undefined && { category: patch.category }),
      ...(patch.targetAmount !== undefined && { targetAmount: patch.targetAmount }), // null removes the target
      ...(patch.description !== undefined && { description: patch.description }),
    },
  });
  return view(updated, await getBalance(prisma, updated.accountId));
}

/** Soft-delete. Refused while the wallet holds money or still has a rule pointing at it. */
export async function archiveWallet(prisma: PrismaClient, userId: string, id: string) {
  const w = await ownedWallet(prisma, userId, id);
  if (w.rule) throw new ApiError("Delete this wallet's split rule first.", 409);
  if ((await getBalance(prisma, w.accountId)) !== 0n) {
    throw new ApiError("Move the remaining balance to your salary account before deleting this wallet.", 409);
  }
  await prisma.wallet.update({ where: { id: w.id }, data: { archivedAt: new Date() } });
  return { ok: true };
}

/**
 * Wallet -> own salary account (FR-11). An internal ledger movement, not a Beneficiary transfer.
 * `idempotencyKey` comes from the client: repeating the same request can never move the money twice.
 */
export async function moveToSalary(
  prisma: PrismaClient,
  input: { userId: string; walletId: string; amount: bigint; idempotencyKey: string }
) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: input.userId } });
  if (user.kycStatus !== "APPROVED") throw new ApiError("Complete identity verification to move money.", 403, { code: "KYC_REQUIRED" });
  const wallet = await ownedWallet(prisma, input.userId, input.walletId);
  const reference = `move:${input.userId}:${input.idempotencyKey}`;

  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Account" WHERE id = ${wallet.accountId} FOR UPDATE`; // serialises concurrent requests

    const existing = await tx.ledgerTransaction.findUnique({ where: { reference }, include: { entries: true } });
    if (existing) {
      const mine = existing.entries.find((e) => e.accountId === wallet.accountId);
      if (!mine || -mine.amount !== input.amount) throw new ApiError("This idempotency key was used for a different request.", 409);
      return { transactionReference: reference, amount: money(input.amount), duplicate: true };
    }

    const available = await getAvailableBalance(tx, wallet.accountId);
    if (input.amount > available) throw new ApiError("Amount is more than the wallet's available balance.", 422, { available: money(available) });

    const salary = await tx.account.findFirstOrThrow({ where: { userId: input.userId, type: "SALARY" } });
    await postTransaction(tx, {
      reference, type: "WALLET_TO_SALARY", description: `Moved from ${wallet.name} to salary account`, status: "SUCCESS",
      entries: [{ accountId: wallet.accountId, amount: -input.amount }, { accountId: salary.id, amount: input.amount }],
    });
    return { transactionReference: reference, amount: money(input.amount), duplicate: false };
  });
}
