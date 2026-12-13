import { LedgerStatus, Prisma, PrismaClient } from "@prisma/client";
import { ApiError } from "./api";
import { formatKobo, money } from "./money";
import { maskAccountNumber } from "./payout-rules";
import { cell, displayRef } from "./tx-format";

export { displayRef };

const TYPES = { salary: ["SALARY_RECEIPT"], wallet: ["WALLET_ALLOCATION", "WALLET_TO_SALARY"], beneficiary: ["BENEFICIARY_TRANSFER", "TRANSFER_REVERSAL"] } as const;
type Kind = keyof typeof TYPES;
export interface TxQuery { kind?: Kind; status?: LedgerStatus; q?: string; from?: Date; to?: Date; page?: number; pageSize?: number }


async function salaryAccountId(prisma: PrismaClient, userId: string) {
  return (await prisma.account.findFirst({ where: { userId, type: "SALARY" }, select: { id: true } }))?.id ?? null;
}

function where(accountId: string, f: TxQuery): Prisma.LedgerEntryWhereInput {
  const q = f.q?.trim();
  const refTail = q?.match(/^PAY-\d{8}-([A-Z0-9]{6})$/i)?.[1]?.toLowerCase(); // searching by the displayed reference
  return {
    accountId,
    ...(f.from || f.to ? { createdAt: { ...(f.from && { gte: f.from }), ...(f.to && { lte: f.to }) } } : {}),
    transaction: {
      ...(f.kind && { type: { in: [...TYPES[f.kind]] } }),
      ...(f.status && { status: f.status }),
      ...(q && { OR: refTail ? [{ id: { endsWith: refTail } }] : [{ description: { contains: q, mode: "insensitive" } }, { reference: { contains: q, mode: "insensitive" } }] }),
    },
  };
}

type Entry = Prisma.LedgerEntryGetPayload<{ include: { transaction: true } }>;

/** Adds destination names and categories (from the split records) to ledger rows. */
async function rows(prisma: PrismaClient, entries: Entry[]) {
  const items = await prisma.executionItem.findMany({ where: { ledgerTxId: { in: entries.map((e) => e.transactionId) } } });
  const byTx = new Map(items.map((i) => [i.ledgerTxId!, i]));
  const wallets = await prisma.wallet.findMany({ where: { id: { in: items.filter((i) => i.destinationType === "WALLET").map((i) => i.destinationId) } }, select: { id: true, name: true, category: true } });
  const bens = await prisma.beneficiary.findMany({ where: { id: { in: items.filter((i) => i.destinationType === "BENEFICIARY").map((i) => i.destinationId) } }, select: { id: true, name: true, category: true } });
  return entries.map((e) => {
    const t = e.transaction, item = byTx.get(t.id);
    const w = item && wallets.find((x) => x.id === item.destinationId), b = item && bens.find((x) => x.id === item.destinationId);
    let destination = t.description, category = "Wallet";
    if (t.type === "SALARY_RECEIPT") category = "Salary";
    else if (t.type === "WALLET_ALLOCATION") { destination = `${w?.name ?? item?.ruleName ?? "Wallet"}`; category = w?.category ?? "Wallet"; }
    else if (t.type === "BENEFICIARY_TRANSFER") { destination = `Transfer to ${b?.name ?? item?.ruleName ?? "beneficiary"}`; category = b?.category ?? "Beneficiary"; }
    else if (t.type === "TRANSFER_REVERSAL") category = "Reversal";
    return { id: t.id, reference: displayRef(t), type: t.type, destination, category, date: e.createdAt, status: t.status, amount: money(e.amount) };
  });
}

export async function listTransactions(prisma: PrismaClient, userId: string, f: TxQuery) {
  const page = Math.max(1, f.page ?? 1), pageSize = Math.min(50, f.pageSize ?? 10);
  const accountId = await salaryAccountId(prisma, userId);
  if (!accountId) return { rows: [], total: 0, page, pageSize };
  const w = where(accountId, f);
  const [total, entries] = await Promise.all([
    prisma.ledgerEntry.count({ where: w }),
    prisma.ledgerEntry.findMany({ where: w, include: { transaction: true }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (page - 1) * pageSize, take: pageSize }),
  ]);
  return { rows: await rows(prisma, entries), total, page, pageSize };
}

export async function getTransaction(prisma: PrismaClient, userId: string, txId: string) {
  const accountId = await salaryAccountId(prisma, userId);
  const entry = accountId ? await prisma.ledgerEntry.findFirst({ where: { accountId, transactionId: txId }, include: { transaction: true } }) : null;
  if (!entry) throw new ApiError("Transaction not found.", 404); // same answer for "doesn't exist" and "not yours"
  const [row] = await rows(prisma, [entry]);
  const t = entry.transaction;
  const item = await prisma.executionItem.findFirst({ where: { ledgerTxId: t.id }, include: { payout: true, execution: true } });
  const ben = item?.destinationType === "BENEFICIARY" ? await prisma.beneficiary.findUnique({ where: { id: item.destinationId } }) : null;
  const salaryPay = t.type === "SALARY_RECEIPT" ? await prisma.salaryPayment.findUnique({ where: { providerReference: t.reference.replace(/^salary:/, "") } }) : null;

  const source = t.type === "SALARY_RECEIPT" ? "Employer (external)" : t.type === "TRANSFER_REVERSAL" ? "Beneficiary bank (reversal)" : "Salary account";
  const dest = t.type === "SALARY_RECEIPT" ? "Salary account" : ben ? `${ben.name} (${ben.bankName} ${maskAccountNumber(ben.accountNumber)})` : row.destination;
  return {
    ...row, source, destinationDetail: dest,
    rule: item?.ruleName ?? null,
    splitType: item?.execution.trigger ?? null, // AUTO or MANUAL
    providerReference: item?.payout?.reference ?? salaryPay?.providerReference ?? null,
    fees: money(0n),
    failureReason: item?.payout && ["FAILED", "REVERSED", "NEEDS_ATTENTION"].includes(item.payout.status) ? item.payout.lastError ?? "The transfer did not complete." : null,
    uncertain: item?.payout ? ["UNCERTAIN", "SUBMITTING", "SUBMITTED"].includes(item.payout.status) : false, // not a failure yet
    receiptAvailable: t.status === "SUCCESS",
  };
}

/** Statement for a period. Totals count only SUCCESS entries, so they reconcile with the ledger (FR-23). */
export async function statement(prisma: PrismaClient, userId: string, from: Date, to: Date) {
  const accountId = await salaryAccountId(prisma, userId);
  if (!accountId) throw new ApiError("You don't have a salary account yet.", 404);
  const opening = (await prisma.ledgerEntry.aggregate({ where: { accountId, status: "SUCCESS", createdAt: { lt: from } }, _sum: { amount: true } }))._sum.amount ?? 0n;
  const entries = await prisma.ledgerEntry.findMany({ where: { accountId, createdAt: { gte: from, lte: to } }, include: { transaction: true }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], take: 5000 });
  const ok = entries.filter((e) => e.status === "SUCCESS");
  const credits = ok.filter((e) => e.amount > 0n).reduce((s, e) => s + e.amount, 0n);
  const debits = ok.filter((e) => e.amount < 0n).reduce((s, e) => s + e.amount, 0n);
  return { opening, credits, debits, closing: opening + credits + debits, lines: await rows(prisma, entries), truncated: entries.length === 5000 };
}

export function statementCsv(s: Awaited<ReturnType<typeof statement>>): string {
  const head = "Date,Reference,Description,Category,Type,Status,Amount (NGN)";
  const lines = s.lines.map((r) => [r.date.toISOString(), r.reference, r.destination, r.category, r.type, r.status].map((v) => cell(String(v))).concat(cell(formatKobo(BigInt(r.amount.kobo)), false)).join(","));
  return [head, ...lines, "", `Opening balance,${formatKobo(s.opening)}`, `Total credits (successful),${formatKobo(s.credits)}`, `Total debits (successful),${formatKobo(s.debits)}`, `Closing balance,${formatKobo(s.closing)}`, "Pending and failed entries are listed but not counted in the totals."].join("\r\n");
}
