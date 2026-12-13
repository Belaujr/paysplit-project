import { PrismaClient } from "@prisma/client";
import { ApiError } from "./api";
import { formatBps, money } from "./money";
import { maskAccountNumber } from "./payout-rules";
import { paystackRequest } from "./paystack-client";

export interface Bank { name: string; code: string }

let bankCache: { at: number; banks: Bank[] } | null = null;

/** Nigerian banks from Paystack. Cached for 24 hours in memory. */
export async function listBanks(): Promise<Bank[]> {
  if (bankCache && Date.now() - bankCache.at < 24 * 3600_000) return bankCache.banks;
  const res = await paystackRequest("GET", "/bank?country=nigeria&currency=NGN&perPage=200");
  const banks: Bank[] = (res.data as any[])
    .filter((b) => b.active !== false)
    .map((b) => ({ name: b.name, code: b.code }))
    .sort((a, b) => a.name.localeCompare(b.name));
  bankCache = { at: Date.now(), banks };
  return banks;
}

/** Looks up the registered account name. Returns null if Paystack can't resolve it. */
export async function resolveAccount(accountNumber: string, bankCode: string): Promise<string | null> {
  try {
    const res = await paystackRequest(
      "GET",
      `/bank/resolve?account_number=${encodeURIComponent(accountNumber)}&bank_code=${encodeURIComponent(bankCode)}`
    );
    return res.data?.account_name ?? null;
  } catch {
    return null;
  }
}

export class BeneficiaryError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

/** Saves a beneficiary (FR-12). Does NOT send any money. The account name always comes from Paystack, never the client. */
export async function createBeneficiary(
  prisma: PrismaClient,
  input: { userId: string; name: string; category: string; bankCode: string; accountNumber: string; narration?: string }
) {
  const banks = await listBanks();
  const bank = banks.find((b) => b.code === input.bankCode);
  if (!bank) throw new BeneficiaryError("Unsupported bank.", 400);

  const dup = await prisma.beneficiary.findFirst({
    where: { userId: input.userId, bankCode: input.bankCode, accountNumber: input.accountNumber, archivedAt: null },
  });
  if (dup) throw new BeneficiaryError("You have already saved this account.", 409);

  const accountName = await resolveAccount(input.accountNumber, input.bankCode);
  if (!accountName) throw new BeneficiaryError("We couldn't verify this account. Check the bank and account number.", 422);

  return prisma.beneficiary.create({
    data: {
      userId: input.userId, name: input.name, category: input.category, bankName: bank.name, bankCode: bank.code,
      accountNumber: input.accountNumber, accountName, narration: input.narration ?? null,
    },
  });
}

async function ownedBeneficiary(prisma: PrismaClient, userId: string, id: string) {
  const b = await prisma.beneficiary.findFirst({ where: { id, userId, archivedAt: null }, include: { rule: true } });
  if (!b) throw new ApiError("Beneficiary not found.", 404);
  return b;
}

/** Details, linked rule and transfer history (FR-13). The account number is masked unless `reveal` is true. */
export async function getBeneficiaryDetail(prisma: PrismaClient, userId: string, id: string, reveal = false) {
  const b = await ownedBeneficiary(prisma, userId, id);
  const where = { destinationType: "BENEFICIARY" as const, destinationId: id };
  const total = await prisma.executionItem.aggregate({ where: { ...where, status: "ALLOCATED" }, _sum: { allocated: true } });
  const items = await prisma.executionItem.findMany({
    where, orderBy: { id: "desc" }, take: 20,
    include: { execution: { select: { createdAt: true } }, payout: true },
  });
  return {
    id: b.id, name: b.name, category: b.category, bankName: b.bankName, accountName: b.accountName, narration: b.narration, createdAt: b.createdAt,
    accountNumber: reveal ? b.accountNumber : maskAccountNumber(b.accountNumber),
    rule: b.rule ? { id: b.rule.id, name: b.rule.name, status: b.rule.status, method: b.rule.method, value: b.rule.method === "FIXED" ? money(b.rule.value) : { percent: formatBps(b.rule.value) } } : null,
    totalAllocated: money(total._sum.allocated ?? 0n),
    transfers: items.map((i) => ({ id: i.id, ruleName: i.ruleName, date: i.execution.createdAt, amount: money(i.allocated), status: i.status, transferStatus: i.payout?.status ?? null })),
  };
}

/** Changing the bank or account number is re-verified with the bank lookup (FR-12). */
export async function updateBeneficiary(
  prisma: PrismaClient, userId: string, id: string,
  patch: { name?: string; category?: string; narration?: string | null; bankCode?: string; accountNumber?: string }
) {
  const b = await ownedBeneficiary(prisma, userId, id);
  const data: Record<string, unknown> = {};
  if (patch.name !== undefined) data.name = patch.name;
  if (patch.category !== undefined) data.category = patch.category;
  if (patch.narration !== undefined) data.narration = patch.narration;
  if (patch.bankCode || patch.accountNumber) {
    const bankCode = patch.bankCode ?? b.bankCode, accountNumber = patch.accountNumber ?? b.accountNumber;
    const bank = (await listBanks()).find((x) => x.code === bankCode);
    if (!bank) throw new ApiError("Unsupported bank.", 400);
    const accountName = await resolveAccount(accountNumber, bankCode);
    if (!accountName) throw new ApiError("We couldn't verify this account. Check the bank and account number.", 422);
    Object.assign(data, { bankCode, bankName: bank.name, accountNumber, accountName, recipientCode: null }); // new details = new Paystack recipient
  }
  await prisma.beneficiary.update({ where: { id: b.id }, data });
  return getBeneficiaryDetail(prisma, userId, id);
}

/** Soft delete. Past transfers stay visible. A beneficiary with a rule must have the rule removed first. */
export async function archiveBeneficiary(prisma: PrismaClient, userId: string, id: string) {
  const b = await ownedBeneficiary(prisma, userId, id);
  if (b.rule) throw new ApiError("Delete this beneficiary's split rule first.", 409);
  await prisma.beneficiary.update({ where: { id: b.id }, data: { archivedAt: new Date() } });
  return { ok: true };
}
