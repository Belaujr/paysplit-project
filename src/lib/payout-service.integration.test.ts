// Runs against a REAL Postgres and DELETES ALL DATA: use a throwaway test database.
// These tests call applyTransferOutcome directly, so they need no Paystack at all.
import { describe, it, expect, beforeEach, afterAll } from "vitest";
import { PrismaClient } from "@prisma/client";
import { recordSalaryReceipt } from "./salary-service";
import { executeSplit } from "./split-service";
import { applyTransferOutcome } from "./payout-service";
import { getAvailableBalance, getBalance } from "./ledger";

const prisma = new PrismaClient();
const NAIRA = 100n;

async function wipe() {
  for (const t of ["PayoutTransfer","ExecutionItem","SplitExecution","LedgerEntry","LedgerTransaction","SplitRule","Wallet","Beneficiary","SalaryPayment","Account","User"])
    await prisma.$executeRawUnsafe(`TRUNCATE TABLE "${t}" CASCADE`);
}

// Salary 300k. Rules: Mum 50k (beneficiary, priority 1) and Rent 100k (wallet, priority 2).
async function setup() {
  const user = await prisma.user.create({
    data: { email: "a@b.com", passwordHash: "x", firstName: "A", lastName: "B", kycStatus: "APPROVED", emailVerified: true },
  });
  const salary = await prisma.account.create({ data: { userId: user.id, type: "SALARY", accountNumber: "9999999999" } });
  const wAcc = await prisma.account.create({ data: { userId: user.id, type: "WALLET" } });
  const rent = await prisma.wallet.create({ data: { userId: user.id, accountId: wAcc.id, name: "Rent", category: "Rent" } });
  const mum = await prisma.beneficiary.create({
    data: { userId: user.id, name: "Mum", category: "Family", bankName: "Zenith Bank", bankCode: "057", accountNumber: "1000000001" },
  });
  await prisma.splitRule.create({ data: { userId: user.id, name: "Mum", method: "FIXED", value: 50_000n * NAIRA, priority: 1, status: "ACTIVE", beneficiaryId: mum.id } });
  await prisma.splitRule.create({ data: { userId: user.id, name: "Rent", method: "FIXED", value: 100_000n * NAIRA, priority: 2, status: "ACTIVE", walletId: rent.id } });
  const { payment } = await recordSalaryReceipt(prisma, { userId: user.id, amount: 300_000n * NAIRA, providerReference: "sal1" });
  const { execution } = await executeSplit(prisma, { salaryPaymentId: payment.id, trigger: "AUTO" });
  const payout = await prisma.payoutTransfer.findFirstOrThrow({});
  return { salary, rent, payment, execution, payout };
}

describe.skipIf(!process.env.DATABASE_URL)("payouts (integration)", () => {
  beforeEach(wipe);
  afterAll(() => prisma.$disconnect());

  it("creates a QUEUED payout and reserves the money while pending", async () => {
    const { salary, payout, execution } = await setup();
    expect(payout.status).toBe("QUEUED");
    expect(payout.reference).toMatch(/^psp_[0-9a-f-]{36}$/);
    expect(execution.status).toBe("PENDING");
    // 300k received, 100k to wallet settled, 50k reserved (pending debit): 150k spendable, 200k settled
    expect(await getBalance(prisma, salary.id)).toBe(200_000n * NAIRA);
    expect(await getAvailableBalance(prisma, salary.id)).toBe(150_000n * NAIRA);
  });

  it("success settles the ledger and completes the execution; repeating it changes nothing", async () => {
    const { salary, payout } = await setup();
    expect(await applyTransferOutcome(prisma, payout.reference, "success")).toBe("APPLIED");
    expect(await applyTransferOutcome(prisma, payout.reference, "success")).toBe("NOOP");
    expect(await getBalance(prisma, salary.id)).toBe(150_000n * NAIRA);
    const ex = await prisma.splitExecution.findFirstOrThrow({});
    expect(ex.status).toBe("SUCCESSFUL");
  });

  it("failure releases the funds, marks the item FAILED and leaves history intact", async () => {
    const { salary, payout } = await setup();
    await applyTransferOutcome(prisma, payout.reference, "failed", "Bank unavailable");
    expect(await getAvailableBalance(prisma, salary.id)).toBe(200_000n * NAIRA); // 50k is free again
    const item = await prisma.executionItem.findFirstOrThrow({ where: { destinationType: "BENEFICIARY" } });
    expect(item.status).toBe("FAILED");
    expect((await prisma.splitExecution.findFirstOrThrow({})).status).toBe("PARTIALLY_COMPLETED");
    expect(await prisma.ledgerTransaction.count({ where: { status: "FAILED" } })).toBe(1); // still visible (FR-22)
  });

  it("a late success after a failure is ignored (no regression)", async () => {
    const { payout } = await setup();
    await applyTransferOutcome(prisma, payout.reference, "failed");
    expect(await applyTransferOutcome(prisma, payout.reference, "success")).toBe("NOOP");
    expect((await prisma.payoutTransfer.findFirstOrThrow({})).status).toBe("FAILED");
  });

  it("reversal AFTER success posts a new reversing transaction instead of rewriting history", async () => {
    const { salary, payout } = await setup();
    await applyTransferOutcome(prisma, payout.reference, "success");
    await applyTransferOutcome(prisma, payout.reference, "reversed");
    expect(await getBalance(prisma, salary.id)).toBe(200_000n * NAIRA); // 50k came back
    expect(await prisma.ledgerTransaction.count({ where: { reference: `reversal:${payout.reference}` } })).toBe(1);
    const sum = await prisma.ledgerEntry.aggregate({ where: { status: "SUCCESS" }, _sum: { amount: true } });
    expect(sum._sum.amount).toBe(0n); // double entry still balances
  });

  it("after a failed payout, Run Now can retry just that rule", async () => {
    const { payment, payout } = await setup();
    await applyTransferOutcome(prisma, payout.reference, "failed");
    const again = await executeSplit(prisma, { salaryPaymentId: payment.id, trigger: "MANUAL" });
    expect(again.execution.items).toHaveLength(1); // only Mum's rule; Rent already allocated
    expect(await prisma.payoutTransfer.count()).toBe(2);
  });

  it("unknown references are reported, not crashed on", async () => {
    await setup();
    expect(await applyTransferOutcome(prisma, "psp_nope", "success")).toBe("NOT_FOUND");
  });
});
