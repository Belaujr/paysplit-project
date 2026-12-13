// Runs against a REAL Postgres and DELETES ALL DATA: use a throwaway test database.
import { describe, it, expect, beforeEach, afterAll } from "vitest";
import { PrismaClient } from "@prisma/client";
import { recordSalaryReceipt } from "./salary-service";
import { executeSplit } from "./split-service";
import { createWallet, archiveWallet, getWalletDetail, moveToSalary, listWallets } from "./wallet-service";
import { activateRule, createRule, deleteRule } from "./rule-service";
import { ApiError } from "./api";
import { getBalance } from "./ledger";

const prisma = new PrismaClient();
const NAIRA = 100n;

async function wipe() {
  for (const t of ["PayoutTransfer","ExecutionItem","SplitExecution","LedgerEntry","LedgerTransaction","SplitRule","Wallet","Beneficiary","SalaryPayment","Account","User"])
    await prisma.$executeRawUnsafe(`TRUNCATE TABLE "${t}" CASCADE`);
}
async function mkUser(email: string, kycStatus: "APPROVED" | "NOT_STARTED" = "APPROVED") {
  const user = await prisma.user.create({ data: { email, passwordHash: "x", firstName: "A", lastName: "B", kycStatus, emailVerified: true } });
  const salary = await prisma.account.create({ data: { userId: user.id, type: "SALARY", accountNumber: email } });
  return { user, salary };
}
const rejects = async (p: Promise<unknown>, status: number) => {
  const e = await p.then(() => null, (err) => err);
  expect(e).toBeInstanceOf(ApiError);
  expect((e as ApiError).status).toBe(status);
  return e as ApiError;
};

describe.skipIf(!process.env.DATABASE_URL)("wallets and rules (integration)", () => {
  beforeEach(wipe);
  afterAll(() => prisma.$disconnect());

  it("starts a new wallet at zero and tracks target progress", async () => {
    const { user } = await mkUser("a@x.com");
    const w = await createWallet(prisma, { userId: user.id, name: "Rent", category: "Rent", targetAmount: 200_000n * NAIRA });
    expect(w.balance.kobo).toBe("0");
    expect(w.progressPercent).toBe(0);
  });

  it("allows only one rule per destination and points to the existing one", async () => {
    const { user } = await mkUser("a@x.com");
    const w = await createWallet(prisma, { userId: user.id, name: "Rent", category: "Rent" });
    const first = await createRule(prisma, user.id, { name: "R1", destinationType: "WALLET", destinationId: w.id, method: "FIXED", value: 1000n, priority: 1 });
    expect(first.status).toBe("DRAFT");
    const err = await rejects(createRule(prisma, user.id, { name: "R2", destinationType: "WALLET", destinationId: w.id, method: "FIXED", value: 1000n, priority: 2 }), 409);
    expect(err.extra.existingRuleId).toBe(first.id);
  });

  it("blocks activation until KYC is approved (backend rule)", async () => {
    const { user } = await mkUser("a@x.com", "NOT_STARTED");
    const w = await createWallet(prisma, { userId: user.id, name: "Rent", category: "Rent" });
    const r = await createRule(prisma, user.id, { name: "R", destinationType: "WALLET", destinationId: w.id, method: "FIXED", value: 1000n, priority: 1 });
    const err = await rejects(activateRule(prisma, user.id, r.id), 403);
    expect(err.extra.code).toBe("KYC_REQUIRED");
    await prisma.user.update({ where: { id: user.id }, data: { kycStatus: "APPROVED" } });
    expect((await activateRule(prisma, user.id, r.id)).status).toBe("ACTIVE");
  });

  it("never lets one user see or use another user's wallet or rule", async () => {
    const a = await mkUser("a@x.com");
    const b = await mkUser("b@x.com");
    const w = await createWallet(prisma, { userId: a.user.id, name: "Mine", category: "Savings" });
    await rejects(getWalletDetail(prisma, b.user.id, w.id), 404);
    await rejects(createRule(prisma, b.user.id, { name: "Steal", destinationType: "WALLET", destinationId: w.id, method: "FIXED", value: 1000n, priority: 1 }), 404);
    expect(await listWallets(prisma, b.user.id)).toHaveLength(0);
  });

  describe("moving money back to the salary account", () => {
    async function fundedWallet() {
      const { user, salary } = await mkUser("a@x.com");
      const w = await createWallet(prisma, { userId: user.id, name: "Savings", category: "Savings" });
      const r = await createRule(prisma, user.id, { name: "Save", destinationType: "WALLET", destinationId: w.id, method: "FIXED", value: 100_000n * NAIRA, priority: 1 });
      await activateRule(prisma, user.id, r.id);
      const { payment } = await recordSalaryReceipt(prisma, { userId: user.id, amount: 300_000n * NAIRA, providerReference: "s1" });
      await executeSplit(prisma, { salaryPaymentId: payment.id, trigger: "AUTO" });
      return { user, salary, w };
    }

    it("moves money once even if the same request is repeated or sent at the same time", async () => {
      const { user, salary, w } = await fundedWallet();
      const req = { userId: user.id, walletId: w.id, amount: 30_000n * NAIRA, idempotencyKey: "key-12345678" };
      const results = await Promise.all([moveToSalary(prisma, req), moveToSalary(prisma, req)]);
      expect(results.filter((r) => r.duplicate)).toHaveLength(1);
      await moveToSalary(prisma, req); // and a later retry
      expect(await getBalance(prisma, salary.id)).toBe(230_000n * NAIRA); // 200k left after the split + 30k, once
      const detail = await getWalletDetail(prisma, user.id, w.id);
      expect(detail.balance.naira).toBe("70000.00");
      expect(detail.totalMovedToSalary.naira).toBe("30000.00");
    });

    it("rejects the same key with a different amount, and amounts over the balance", async () => {
      const { user, w } = await fundedWallet();
      await moveToSalary(prisma, { userId: user.id, walletId: w.id, amount: 10_000n * NAIRA, idempotencyKey: "key-aaaaaaaa" });
      await rejects(moveToSalary(prisma, { userId: user.id, walletId: w.id, amount: 20_000n * NAIRA, idempotencyKey: "key-aaaaaaaa" }), 409);
      await rejects(moveToSalary(prisma, { userId: user.id, walletId: w.id, amount: 999_999n * NAIRA, idempotencyKey: "key-bbbbbbbb" }), 422);
    });

    it("refuses to delete a wallet that has money or a rule, then allows it when empty", async () => {
      const { user, w } = await fundedWallet();
      await rejects(archiveWallet(prisma, user.id, w.id), 409); // has a rule
      const rule = await prisma.splitRule.findFirstOrThrow({ where: { walletId: w.id } });
      await deleteRule(prisma, user.id, rule.id);
      await rejects(archiveWallet(prisma, user.id, w.id), 409); // still has 100k
      await moveToSalary(prisma, { userId: user.id, walletId: w.id, amount: 100_000n * NAIRA, idempotencyKey: "key-cccccccc" });
      expect(await archiveWallet(prisma, user.id, w.id)).toEqual({ ok: true });
      expect(await listWallets(prisma, user.id)).toHaveLength(0);
      expect(await prisma.wallet.count()).toBe(1); // soft delete: the row and its history remain
    });
  });
});
