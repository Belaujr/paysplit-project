import { Prisma, PrismaClient, LedgerStatus } from "@prisma/client";

export type Tx = Prisma.TransactionClient;

export interface EntryInput {
  accountId: string;
  amount: bigint; // positive = credit (money in), negative = debit (money out)
}

export interface PostTransactionInput {
  reference: string; // globally unique; also acts as an idempotency key
  type: string;
  description: string;
  status: LedgerStatus;
  entries: EntryInput[];
}

/**
 * The ONLY function that writes money movements.
 * Rules: at least 2 entries, no zero entries, and all entries must sum to exactly 0.
 * (Money never appears or disappears; it only moves between accounts.)
 * Call it inside prisma.$transaction so the transaction and its entries are saved together or not at all.
 */
export async function postTransaction(tx: Tx, input: PostTransactionInput) {
  const { entries } = input;
  if (entries.length < 2) throw new Error("A ledger transaction needs at least 2 entries");
  if (entries.some((e) => e.amount === 0n)) throw new Error("Ledger entries cannot be zero");
  const sum = entries.reduce((s, e) => s + e.amount, 0n);
  if (sum !== 0n) throw new Error(`Unbalanced ledger transaction (sum = ${sum})`);

  const existing = await tx.ledgerTransaction.findUnique({ where: { reference: input.reference } });
  if (existing) return { transaction: existing, created: false };

  const transaction = await tx.ledgerTransaction.create({
    data: {
      reference: input.reference,
      type: input.type,
      description: input.description,
      status: input.status,
      entries: {
        create: entries.map((e) => ({ accountId: e.accountId, amount: e.amount, status: input.status })),
      },
    },
  });
  return { transaction, created: true };
}

type Db = Pick<PrismaClient, "ledgerEntry"> | Tx;

/** Settled balance: only SUCCESS entries. */
export async function getBalance(db: Db, accountId: string): Promise<bigint> {
  const r = await db.ledgerEntry.aggregate({
    where: { accountId, status: "SUCCESS" },
    _sum: { amount: true },
  });
  return r._sum.amount ?? 0n;
}

/** Spendable balance: settled balance minus money already committed to PENDING debits. */
export async function getAvailableBalance(db: Db, accountId: string): Promise<bigint> {
  const settled = await getBalance(db, accountId);
  const pending = await db.ledgerEntry.aggregate({
    where: { accountId, status: "PENDING", amount: { lt: 0n } },
    _sum: { amount: true },
  });
  return settled + (pending._sum.amount ?? 0n);
}

/** The "outside world" account: salary comes from it, beneficiary payouts go to it. */
export async function getExternalAccountId(tx: Tx): Promise<string> {
  const acc = await tx.account.upsert({
    where: { code: "EXTERNAL" },
    update: {},
    create: { code: "EXTERNAL", type: "EXTERNAL" },
  });
  return acc.id;
}
