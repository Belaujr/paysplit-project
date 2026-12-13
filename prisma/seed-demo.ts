// Creates the accounts and sample data mentors use to try the app. Safe to run again: it never duplicates anything.
// Run it once against the database your deployed app uses:   npm run seed:demo
// It needs no Paystack call. The salary account is a pretend one (demo mode), and no real money moves.
import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { hashPassword } from "../src/lib/auth-crypto";
import { recordSalaryReceipt } from "../src/lib/salary-service";
import { executeSplit } from "../src/lib/split-service";
import { processPayouts } from "../src/lib/payout-service";

const prisma = new PrismaClient();
const NAIRA = 100n;
const ADMIN = { email: "admin@paysplit.demo", password: "Admin@12345" };
const USER = { email: "demo@paysplit.demo", password: "Demo@12345" };

async function main() {
  const admin = await prisma.user.upsert({
    where: { email: ADMIN.email }, update: { isAdmin: true },
    create: { email: ADMIN.email, passwordHash: await hashPassword(ADMIN.password), firstName: "Demo", lastName: "Admin", emailVerified: true, isAdmin: true, phone: "+2348000000000" },
  });

  const user = await prisma.user.upsert({
    where: { email: USER.email }, update: {},
    create: { email: USER.email, passwordHash: await hashPassword(USER.password), firstName: "Demo", lastName: "User", emailVerified: true, kycStatus: "APPROVED", country: "NG", phone: "+2348012345678", expectedSalaryDay: 25 },
  });

  if (!(await prisma.account.findFirst({ where: { userId: user.id, type: "SALARY" } }))) {
    await prisma.account.create({ data: { userId: user.id, type: "SALARY", accountNumber: "9900000001", bankName: "Test Bank (demo)", accountName: "Demo User" } });
  }

  const wallet = async (name: string, category: string, target: bigint) => {
    const found = await prisma.wallet.findFirst({ where: { userId: user.id, name } });
    if (found) return found;
    const account = await prisma.account.create({ data: { userId: user.id, type: "WALLET" } });
    return prisma.wallet.create({ data: { userId: user.id, accountId: account.id, name, category, targetAmount: target } });
  };
  const rent = await wallet("Rent", "Rent", 500_000n * NAIRA);
  const savings = await wallet("Savings", "Savings", 1_000_000n * NAIRA);
  await wallet("Emergency", "Emergency", 300_000n * NAIRA);

  const mum = (await prisma.beneficiary.findFirst({ where: { userId: user.id, name: "Mum" } })) ??
    (await prisma.beneficiary.create({ data: { userId: user.id, name: "Mum", category: "Family", bankName: "Zenith Bank", bankCode: "057", accountNumber: "1000000001", accountName: "Mum (demo account)", narration: "Monthly support" } }));

  const rule = async (name: string, priority: number, method: "FIXED" | "PERCENTAGE", value: bigint, dest: { walletId?: string; beneficiaryId?: string }) => {
    if (!(await prisma.splitRule.findFirst({ where: { userId: user.id, name } })))
      await prisma.splitRule.create({ data: { userId: user.id, name, method, value, priority, status: "ACTIVE", ...dest } });
  };
  await rule("Rent", 1, "FIXED", 200_000n * NAIRA, { walletId: rent.id });
  await rule("Mum's allowance", 2, "FIXED", 50_000n * NAIRA, { beneficiaryId: mum.id });
  await rule("Savings (10%)", 3, "PERCENTAGE", 1000n, { walletId: savings.id });

  // One past salary so the dashboard, transactions and split history have something to show
  if ((await prisma.salaryPayment.count({ where: { userId: user.id } })) === 0) {
    const { payment } = await recordSalaryReceipt(prisma, { userId: user.id, amount: 850_000n * NAIRA, providerReference: "demo_salary_seed_1" });
    await executeSplit(prisma, { salaryPaymentId: payment.id, trigger: "AUTO" });
    try { await processPayouts(prisma); } catch (e) { console.log("(payout step skipped:", e instanceof Error ? e.message : e, ")"); }
  }

  console.log("\nDemo accounts ready (share these with the mentors):");
  console.log(`  Admin  (/admin/login): ${ADMIN.email}  /  ${ADMIN.password}`);
  console.log(`  User   (landing page): ${USER.email}  /  ${USER.password}`);
  console.log(`  Admin id: ${admin.id}`);
}

main().finally(() => prisma.$disconnect());
