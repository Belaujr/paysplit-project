// Creates a ready-to-test user: KYC approved, real Paystack TEST salary account, 2 wallets, 1 beneficiary, 3 rules.
// Run:  npx tsx prisma/seed.ts
import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { provisionSalaryAccount } from "../src/lib/virtual-account";

const prisma = new PrismaClient();
const NAIRA = 100n;

async function main() {
  const user = await prisma.user.upsert({
    where: { email: "paysplit.test@example.com" },
    // If you registered this email in the app first, this keeps your real password and just approves the user.
    update: { kycStatus: "APPROVED", emailVerified: true, phone: "08012345678", country: "NG", expectedSalaryDay: 25 },
    create: {
      email: "paysplit.test@example.com", passwordHash: "not-a-real-hash",
      firstName: "Test", lastName: "User", phone: "08012345678", country: "NG",
      emailVerified: true, kycStatus: "APPROVED", expectedSalaryDay: 25,
    },
  });

  const salary = await provisionSalaryAccount(prisma, user.id);

  const wallet = async (name: string, category: string) => {
    const existing = await prisma.wallet.findFirst({ where: { userId: user.id, name } });
    if (existing) return existing;
    const account = await prisma.account.create({ data: { userId: user.id, type: "WALLET" } });
    return prisma.wallet.create({ data: { userId: user.id, accountId: account.id, name, category } });
  };
  const rent = await wallet("Rent", "Rent");
  const savings = await wallet("Savings", "Savings");
  const mum =
    (await prisma.beneficiary.findFirst({ where: { userId: user.id, name: "Mum" } })) ??
    (await prisma.beneficiary.create({
      data: { userId: user.id, name: "Mum", category: "Family", bankName: "Zenith Bank", bankCode: "057", accountNumber: "1000000001", accountName: "Test Beneficiary" },
    }));

  const rule = async (name: string, priority: number, value: bigint, dest: { walletId?: string; beneficiaryId?: string }) => {
    const exists = await prisma.splitRule.findFirst({ where: { userId: user.id, name } });
    if (!exists)
      await prisma.splitRule.create({
        data: { userId: user.id, name, method: "FIXED", value, priority, status: "ACTIVE", ...dest },
      });
  };
  await rule("Rent", 1, 200_000n * NAIRA, { walletId: rent.id });
  await rule("Mum", 2, 50_000n * NAIRA, { beneficiaryId: mum.id });
  await rule("Savings", 3, 100_000n * NAIRA, { walletId: savings.id });

  console.log("User id:       ", user.id);
  console.log("Salary account:", salary.accountNumber, "|", salary.bankName, "|", salary.accountName);
}

main().finally(() => prisma.$disconnect());
