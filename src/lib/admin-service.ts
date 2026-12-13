import { Prisma, PrismaClient } from "@prisma/client";
import { ApiError } from "./api";
import { TEST_REF_PREFIX, payInEligibility } from "./admin-rules";
import { executionDetailView } from "./execution-view";
import { money } from "./money";
import { maskAccountNumber } from "./payout-rules";
import { listRules } from "./rule-service";
import { listTransactions } from "./transaction-service";
import { listWallets } from "./wallet-service";

const customers = { isAdmin: false } as const;
const name = (u: { firstName: string; lastName: string }) => `${u.firstName} ${u.lastName}`;

export async function adminOverview(prisma: PrismaClient) {
  const [total, verified, pending] = await Promise.all([
    prisma.user.count({ where: customers }), prisma.user.count({ where: { ...customers, kycStatus: "APPROVED" } }), prisma.user.count({ where: { ...customers, kycStatus: "PENDING_REVIEW" } }),
  ]);
  const real = { NOT: { providerReference: { startsWith: TEST_REF_PREFIX } } };
  const [paid, payers, testPaid] = await Promise.all([
    prisma.salaryPayment.aggregate({ where: real, _sum: { amount: true } }),
    prisma.salaryPayment.groupBy({ by: ["userId"], where: real }),
    prisma.salaryPayment.aggregate({ where: { providerReference: { startsWith: TEST_REF_PREFIX } }, _sum: { amount: true } }),
  ]);
  const [users, payments] = await Promise.all([
    prisma.user.findMany({ where: customers, orderBy: { createdAt: "desc" }, take: 5 }),
    prisma.salaryPayment.findMany({ orderBy: { createdAt: "desc" }, take: 5, include: { user: { select: { firstName: true, lastName: true, email: true } } } }),
  ]);
  return {
    totalUsers: total, verifiedUsers: verified, unverifiedUsers: total - verified, pendingReview: pending,
    verificationRate: total ? Math.round((verified * 100) / total) : 0,
    totalSalaryPaid: money(paid._sum.amount ?? 0n), employeesPaid: payers.length,
    testPayInsTotal: money(testPaid._sum.amount ?? 0n), // shown apart: test money is not salary
    recentUsers: users.map((u) => ({ id: u.id, name: name(u), email: u.email, joined: u.createdAt, verified: u.kycStatus === "APPROVED", kycStatus: u.kycStatus })),
    recentPayments: payments.map((p) => ({ id: p.id, userId: p.userId, name: name(p.user), email: p.user.email, reference: p.providerReference, isTest: p.providerReference.startsWith(TEST_REF_PREFIX), status: "Completed", amount: money(p.amount), date: p.createdAt })),
  };
}

export async function listUsers(prisma: PrismaClient, f: { q?: string; filter?: "verified" | "unverified"; page?: number; pageSize?: number }) {
  const page = Math.max(1, f.page ?? 1), pageSize = f.pageSize ?? 10;
  const q = f.q?.trim();
  const where: Prisma.UserWhereInput = {
    ...customers,
    ...(f.filter === "verified" && { kycStatus: "APPROVED" }),
    ...(f.filter === "unverified" && { kycStatus: { not: "APPROVED" } }),
    ...(q && { OR: [{ firstName: { contains: q, mode: "insensitive" } }, { lastName: { contains: q, mode: "insensitive" } }, { email: { contains: q, mode: "insensitive" } }] }),
  };
  const [total, users] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * pageSize, take: pageSize, include: { accounts: { where: { type: "SALARY" } }, salaryPayments: { orderBy: { createdAt: "desc" }, take: 1 } } }),
  ]);
  const sums = await prisma.salaryPayment.groupBy({ by: ["userId"], where: { userId: { in: users.map((u) => u.id) } }, _sum: { amount: true } });
  const paid = new Map(sums.map((s) => [s.userId, s._sum.amount ?? 0n]));
  return {
    total, page, pageSize,
    rows: users.map((u) => {
      const acct = u.accounts[0];
      const e = payInEligibility({ kycStatus: u.kycStatus, accountNumber: acct?.accountNumber ?? null });
      return {
        id: u.id, name: name(u), email: u.email, country: u.country, joined: u.createdAt, kycStatus: u.kycStatus,
        salaryAccount: acct?.accountNumber ? { bankName: acct.bankName, accountNumber: acct.accountNumber } : null,
        totalPaid: money(paid.get(u.id) ?? 0n), expectedSalaryDay: u.expectedSalaryDay,
        lastSalary: u.salaryPayments[0] ? money(u.salaryPayments[0].amount) : null,
        canPayIn: e.eligible, payInBlockedReason: e.reason,
      };
    }),
  };
}

/** Everything the admin needs about one user. Beneficiary account numbers are masked (FR-31). */
export async function getUserDetail(prisma: PrismaClient, id: string) {
  const user = await prisma.user.findFirst({ where: { id, ...customers }, include: { accounts: { where: { type: "SALARY" } } } });
  if (!user) throw new ApiError("User not found.", 404);
  const acct = user.accounts[0];
  const [transactions, rules, wallets, bens, executions, payments] = await Promise.all([
    listTransactions(prisma, id, { pageSize: 20 }), listRules(prisma, id), listWallets(prisma, id),
    prisma.beneficiary.findMany({ where: { userId: id, archivedAt: null }, include: { rule: true }, orderBy: { createdAt: "desc" } }),
    prisma.splitExecution.findMany({ where: { userId: id }, orderBy: { createdAt: "desc" }, take: 10, include: { items: { include: { payout: true } } } }),
    prisma.salaryPayment.findMany({ where: { userId: id }, orderBy: { createdAt: "desc" }, take: 10 }),
  ]);
  const e = payInEligibility({ kycStatus: user.kycStatus, accountNumber: acct?.accountNumber ?? null });
  return {
    user: { id: user.id, name: name(user), email: user.email, country: user.country, phone: user.phone, joined: user.createdAt, kycStatus: user.kycStatus, emailVerified: user.emailVerified, expectedSalaryDay: user.expectedSalaryDay },
    salaryAccount: acct?.accountNumber ? { bankName: acct.bankName, accountNumber: acct.accountNumber, accountName: acct.accountName } : null,
    canPayIn: e.eligible, payInBlockedReason: e.reason,
    counts: { wallets: wallets.length, beneficiaries: bens.length, activeRules: rules.filter((r: { status: string }) => r.status === "ACTIVE").length },
    walletsTotal: money(wallets.reduce((s, w) => s + BigInt(w.balance.kobo), 0n)),
    transactions: transactions.rows, rules, wallets,
    beneficiaries: bens.map((b) => ({ id: b.id, name: b.name, category: b.category, bankName: b.bankName, accountNumber: maskAccountNumber(b.accountNumber), hasRule: !!b.rule })),
    executions: executions.map(executionDetailView), // each run: which rules ran, requested vs allocated, skipped reasons
    salaryPayments: payments.map((p) => ({ id: p.id, reference: p.providerReference, isTest: p.providerReference.startsWith(TEST_REF_PREFIX), amount: money(p.amount), date: p.createdAt })),
  };
}

export async function listSalaryPayments(prisma: PrismaClient, f: { q?: string; page?: number }) {
  const page = Math.max(1, f.page ?? 1), pageSize = 10, q = f.q?.trim();
  const where: Prisma.SalaryPaymentWhereInput = q ? { OR: [{ providerReference: { contains: q, mode: "insensitive" } }, { user: { OR: [{ email: { contains: q, mode: "insensitive" } }, { firstName: { contains: q, mode: "insensitive" } }, { lastName: { contains: q, mode: "insensitive" } }] } }] } : {};
  const [total, rows] = await Promise.all([prisma.salaryPayment.count({ where }), prisma.salaryPayment.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * pageSize, take: pageSize, include: { user: { select: { firstName: true, lastName: true, email: true } } } })]);
  return { total, page, pageSize, rows: rows.map((p) => ({ id: p.id, userId: p.userId, name: name(p.user), email: p.user.email, reference: p.providerReference, isTest: p.providerReference.startsWith(TEST_REF_PREFIX), amount: money(p.amount), date: p.createdAt })) };
}

export async function listPayIns(prisma: PrismaClient) {
  const runs = await prisma.adminPayIn.findMany({ orderBy: { createdAt: "desc" }, take: 20 });
  const users = await prisma.user.findMany({ where: { id: { in: runs.map((r) => r.userId) } }, select: { id: true, firstName: true, lastName: true } });
  const payments = await prisma.salaryPayment.findMany({ where: { providerReference: { in: runs.map((r) => r.reference) } }, include: { executions: { include: { items: { include: { payout: true } } } } } });
  return runs.map((r) => {
    const u = users.find((x) => x.id === r.userId), ex = payments.find((p) => p.providerReference === r.reference)?.executions[0];
    return { id: r.id, date: r.createdAt, adminId: r.adminId, userId: r.userId, userName: u ? name(u) : "Unknown user", amount: money(r.amount), result: r.result, reference: r.reference, execution: ex ? executionDetailView(ex) : null };
  });
}
