// Runs against a REAL Postgres. It DELETES ALL DATA, so point DATABASE_URL at a throwaway test database!
import { describe, it, expect, beforeEach, afterAll } from "vitest";
import { PrismaClient } from "@prisma/client";
import { recordSalaryReceipt } from "./salary-service";
import { executeSplit } from "./split-service";
import { getBalance } from "./ledger";

const prisma = new PrismaClient();
const NAIRA = 100n;

async function wipe() {
  for (const t of ["PayoutTransfer","ExecutionItem","SplitExecution","LedgerEntry","LedgerTransaction","SplitRule","Wallet","Beneficiary","SalaryPayment","Account","User"])
    await prisma.$executeRawUnsafe(`TRUNCATE TABLE "${t}" CASCADE`);
}

async function setup() {
  const user = await prisma.user.create({
    data: { email: "a@b.com", passwordHash: "x", firstName: "A", lastName: "B", kycStatus: "APPROVED" },
  });
  const salary = await prisma.account.create({ data: { userId: user.id, type: "SALARY" } });
  const mkWallet = async (name: string) => {
    const acc = await prisma.account.create({ data: { userId: user.id, type: "WALLET" } });
    return prisma.wallet.create({ data: { userId: user.id, accountId: acc.id, name, category: "Savings" } });
  };
  const rent = await mkWallet("Rent");
  const save = await mkWallet("Savings");
  const mum = await prisma.beneficiary.create({
    data: { userId: user.id, name: "Mum", category: "Family", bankName: "Zenith Bank", bankCode: "057", accountNumber: "1000000001" },
  });
  const rule = (name: string, priority: number, value: bigint, dest: object) =>
    prisma.splitRule.create({ data: { userId: user.id, name, method: "FIXED", value, priority, status: "ACTIVE", ...dest } });
  await rule("Rent", 1, 200_000n * NAIRA, { walletId: rent.id });
  await rule("Mum", 2, 50_000n * NAIRA, { beneficiaryId: mum.id });
  await rule("Savings", 3, 100_000n * NAIRA, { walletId: save.id });
  return { user, salary, rent, save };
}

describe.skipIf(!process.env.DATABASE_URL)("split service (integration)", () => {
  beforeEach(wipe);
  afterAll(() => prisma.$disconnect());

  it("ignores a duplicate salary webhook", async () => {
    const { user, salary } = await setup();
    const a = await recordSalaryReceipt(prisma, { userId: user.id, amount: 500_000n * NAIRA, providerReference: "ref1" });
    const b = await recordSalaryReceipt(prisma, { userId: user.id, amount: 500_000n * NAIRA, providerReference: "ref1" });
    expect(a.duplicate).toBe(false);
    expect(b.duplicate).toBe(true);
    expect(await getBalance(prisma, salary.id)).toBe(500_000n * NAIRA);
  });

  it("splits salary and keeps the ledger balanced", async () => {
    const { user, salary, rent } = await setup();
    const { payment } = await recordSalaryReceipt(prisma, { userId: user.id, amount: 500_000n * NAIRA, providerReference: "ref2" });
    const { execution } = await executeSplit(prisma, { salaryPaymentId: payment.id, trigger: "AUTO" });
    expect(execution.status).toBe("PENDING"); // Mum's transfer is awaiting Paystack
    expect(await getBalance(prisma, rent.accountId)).toBe(200_000n * NAIRA);
    // settled salary balance excludes nothing yet; pending debit is tracked separately
    const sum = await prisma.ledgerEntry.aggregate({ _sum: { amount: true } });
    expect(sum._sum.amount).toBe(0n); // double-entry: everything nets to zero
  });

  it("auto-split twice, and two simultaneous auto-splits, create ONE execution", async () => {
    const { user } = await setup();
    const { payment } = await recordSalaryReceipt(prisma, { userId: user.id, amount: 500_000n * NAIRA, providerReference: "ref3" });
    await Promise.all([
      executeSplit(prisma, { salaryPaymentId: payment.id, trigger: "AUTO" }),
      executeSplit(prisma, { salaryPaymentId: payment.id, trigger: "AUTO" }),
    ]);
    expect(await prisma.splitExecution.count()).toBe(1);
  });

  it("Run Now after a full auto-split does nothing (no double allocation)", async () => {
    const { user } = await setup();
    const { payment } = await recordSalaryReceipt(prisma, { userId: user.id, amount: 500_000n * NAIRA, providerReference: "ref4" });
    await executeSplit(prisma, { salaryPaymentId: payment.id, trigger: "AUTO" });
    await expect(executeSplit(prisma, { salaryPaymentId: payment.id, trigger: "MANUAL" })).rejects.toThrow();
  });

  it("skips what it can't afford; Run Now won't re-pay rules that already succeeded", async () => {
    const { user, rent } = await setup();
    // 300k: Rent 200k ok, Mum 50k ok, Savings 100k skipped (50k left)
    const { payment } = await recordSalaryReceipt(prisma, { userId: user.id, amount: 300_000n * NAIRA, providerReference: "ref5" });
    const { execution } = await executeSplit(prisma, { salaryPaymentId: payment.id, trigger: "AUTO" });
    expect(execution.items.find((i) => i.ruleName === "Savings")!.status).toBe("SKIPPED_INSUFFICIENT_FUNDS");
    // Still can't afford it: manual run runs only Savings, skips again, Rent is NOT paid twice
    const again = await executeSplit(prisma, { salaryPaymentId: payment.id, trigger: "MANUAL" });
    expect(again.execution.items).toHaveLength(1);
    expect(await getBalance(prisma, rent.accountId)).toBe(200_000n * NAIRA);
  });

  it("two simultaneous Run Now calls never over-allocate", async () => {
    const { user, salary } = await setup();
    const { payment } = await recordSalaryReceipt(prisma, { userId: user.id, amount: 300_000n * NAIRA, providerReference: "ref6" });
    await executeSplit(prisma, { salaryPaymentId: payment.id, trigger: "AUTO" });
    await Promise.allSettled([
      executeSplit(prisma, { salaryPaymentId: payment.id, trigger: "MANUAL" }),
      executeSplit(prisma, { salaryPaymentId: payment.id, trigger: "MANUAL" }),
    ]);
    const items = await prisma.executionItem.findMany({ where: { status: { in: ["ALLOCATED", "PENDING"] } } });
    const total = items.reduce((s, i) => s + i.allocated, 0n);
    expect(total).toBeLessThanOrEqual(300_000n * NAIRA);
  });

  it("blocks splitting when KYC is not approved", async () => {
    const { user } = await setup();
    const { payment } = await recordSalaryReceipt(prisma, { userId: user.id, amount: 500_000n * NAIRA, providerReference: "ref7" });
    await prisma.user.update({ where: { id: user.id }, data: { kycStatus: "PENDING_REVIEW" } });
    await expect(executeSplit(prisma, { salaryPaymentId: payment.id, trigger: "AUTO" })).rejects.toThrow(/KYC/);
  });
});
