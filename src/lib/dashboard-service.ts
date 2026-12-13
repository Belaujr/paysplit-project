import { PrismaClient } from "@prisma/client";
import { getAvailableBalance } from "./ledger";
import { money } from "./money";
import { nextExpectedSalaryDate } from "./salary-date";
import { listWallets } from "./wallet-service";

const ALLOC = ["WALLET_ALLOCATION", "BENEFICIARY_TRANSFER", "TRANSFER_REVERSAL"]; // reversals give money back

/**
 * Everything the dashboard shows (FR-21), derived from the ledger.
 * Only the SALARY account's entries are used, so internal wallet moves are never counted as new income,
 * and only SUCCESS entries are summed, so pending or failed money never looks like a completed allocation.
 */
export async function getDashboard(prisma: PrismaClient, userId: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  const salary = await prisma.account.findFirst({ where: { userId, type: "SALARY" } });
  const wallets = await listWallets(prisma, userId);
  const activeRules = await prisma.splitRule.count({ where: { userId, status: "ACTIVE" } });

  const since = new Date(); since.setUTCMonth(since.getUTCMonth() - 8, 1); since.setUTCHours(0, 0, 0, 0);
  const entries = salary
    ? await prisma.ledgerEntry.findMany({ where: { accountId: salary.id, createdAt: { gte: since } }, include: { transaction: true }, orderBy: { createdAt: "desc" } })
    : [];
  const ok = entries.filter((e) => e.status === "SUCCESS");
  const key = (d: Date) => d.toISOString().slice(0, 7);
  const sum = (f: (e: (typeof ok)[number]) => boolean) => ok.filter(f).reduce((s, e) => s + e.amount, 0n);
  const thisMonth = key(new Date());
  const inMonth = (e: (typeof ok)[number]) => key(e.createdAt) === thisMonth;

  const received = sum((e) => e.transaction.type === "SALARY_RECEIPT" && inMonth(e));
  const toWallets = -sum((e) => e.transaction.type === "WALLET_ALLOCATION" && inMonth(e));
  const toBeneficiaries = -sum((e) => ["BENEFICIARY_TRANSFER", "TRANSFER_REVERSAL"].includes(e.transaction.type) && inMonth(e));
  const allocated = toWallets + toBeneficiaries;
  const balance = salary ? await getAvailableBalance(prisma, salary.id) : 0n;

  const months = Array.from({ length: 9 }, (_, i) => { const d = new Date(since); d.setUTCMonth(since.getUTCMonth() + i); return key(d); });
  const chart = months.map((m) => ({
    month: m,
    inflow: money(sum((e) => e.transaction.type === "SALARY_RECEIPT" && key(e.createdAt) === m)),
    outflow: money(-sum((e) => ALLOC.includes(e.transaction.type) && key(e.createdAt) === m)),
  }));

  const hasSalaryAccount = !!salary?.accountNumber;
  const setupDone = !!user.expectedSalaryDay && wallets.length > 0 && activeRules > 0;
  const kycDone = user.kycStatus === "APPROVED";

  return {
    user: { firstName: user.firstName, kycStatus: user.kycStatus },
    salaryAccount: hasSalaryAccount ? { accountNumber: salary!.accountNumber, bankName: salary!.bankName, accountName: salary!.accountName } : null,
    period: "This month", // every period-based figure below uses this month
    balance: money(balance),
    salaryReceived: money(received),
    totalAllocated: money(allocated),
    allocationPercent: received > 0n ? Number((allocated * 10_000n) / received) / 100 : null,
    totalInWallets: money(wallets.reduce((s, w) => s + BigInt(w.balance.kobo), 0n)),
    walletCount: wallets.length,
    activeRuleCount: activeRules,
    partition: { wallets: money(toWallets), beneficiaries: money(toBeneficiaries), remaining: money(balance) },
    nextExpectedSalaryDate: user.expectedSalaryDay ? nextExpectedSalaryDate(user.expectedSalaryDay) : null, // an estimate, not a receipt
    chart,
    recent: entries.slice(0, 5).map((e) => ({
      reference: e.transaction.reference, description: e.transaction.description, type: e.transaction.type,
      status: e.status, amount: money(e.amount), date: e.createdAt,
    })),
    wallets,
    onboarding: {
      percent: 34 + (kycDone ? 33 : 0) + (setupDone ? 33 : 0),
      steps: { signup: true, kyc: kycDone, setup: setupDone },
      complete: kycDone && setupDone && hasSalaryAccount,
    },
  };
}
