import { Prisma, PrismaClient } from "@prisma/client";
import { TEST_REF_PREFIX } from "./admin-rules";
import { sendEmail } from "./email";
import * as T from "./email-templates";
import { type PrefKey, resolvePrefs } from "./notification-prefs";

/**
 * Sends one notification email at most once per event.
 *  - `optional` emails respect the user's switch in Settings; security and account emails ignore it.
 *  - the unique `dedupeKey` stops the same event emailing twice, even if a webhook or job runs again.
 *  - a send failure is logged and swallowed: an email problem must never undo or block a money action.
 */
export async function notify(prisma: PrismaClient, n: { userId: string; dedupeKey: string; optional?: PrefKey; build: (u: { firstName: string }) => T.Mail }): Promise<boolean> {
  try {
    const user = await prisma.user.findUnique({ where: { id: n.userId } });
    if (!user) return false;
    if (n.optional && !resolvePrefs(user.emailPrefs)[n.optional]) return false;
    try { await prisma.notificationLog.create({ data: { userId: user.id, dedupeKey: n.dedupeKey } }); }
    catch (e) { if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return false; throw e; } // already sent
    const mail = n.build(user);
    try { await sendEmail(user.email, mail.subject, mail.html); return true; }
    catch (e) { await prisma.notificationLog.delete({ where: { dedupeKey: n.dedupeKey } }).catch(() => {}); console.error("email failed", e); return false; }
  } catch (e) { console.error("notify failed", e); return false; }
}

export const notifyWelcome = (prisma: PrismaClient, userId: string) =>
  notify(prisma, { userId, dedupeKey: `welcome:${userId}`, build: (u) => T.welcome(u.firstName) });

export const notifyKycResult = (prisma: PrismaClient, userId: string, referenceId: string, status: string) =>
  ["APPROVED", "PENDING_REVIEW", "ACTION_REQUIRED", "REJECTED"].includes(status)
    ? notify(prisma, { userId, dedupeKey: `kyc:${referenceId}:${status}`, build: (u) => T.kycResult(u.firstName, status as "APPROVED") })
    : Promise.resolve(false);

export const notifyPasswordChanged = (prisma: PrismaClient, userId: string) =>
  notify(prisma, { userId, dedupeKey: `pwchanged:${userId}:${Date.now()}`, build: (u) => T.passwordChanged(u.firstName) });

export async function notifySalaryReceived(prisma: PrismaClient, paymentId: string) {
  const p = await prisma.salaryPayment.findUnique({ where: { id: paymentId } });
  if (!p || p.providerReference.startsWith(TEST_REF_PREFIX)) return false; // admin test money is not a real salary
  return notify(prisma, { userId: p.userId, dedupeKey: `salary:${p.providerReference}`, optional: "salaryReceived", build: (u) => T.salaryReceived(u.firstName, p.amount) });
}

/** Receipt when a transfer succeeds; alert when it fails or is reversed. */
export async function notifyTransferOutcome(prisma: PrismaClient, reference: string, outcome: "success" | "failed" | "reversed") {
  const p = await prisma.payoutTransfer.findUnique({ where: { reference }, include: { beneficiary: true } });
  if (!p) return false;
  const userId = p.beneficiary.userId, key = `transfer:${reference}:${outcome}`;
  return outcome === "success"
    ? notify(prisma, { userId, dedupeKey: key, optional: "transferReceipt", build: (u) => T.transferReceipt(u.firstName, p.amount, p.beneficiary.name, `PAY-${p.id.slice(-6).toUpperCase()}`, new Date().toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" })) })
    : notify(prisma, { userId, dedupeKey: key, optional: "failedTransfer", build: (u) => T.failedTransfer(u.firstName, p.amount, p.beneficiary.name) });
}

/** Run once a month (see /api/cron/monthly-summary). Summarises `month` (1-12) of `year`. */
export async function sendMonthlySummaries(prisma: PrismaClient, year: number, month: number) {
  const from = new Date(Date.UTC(year, month - 1, 1)), to = new Date(Date.UTC(year, month, 1));
  const label = from.toLocaleString("en", { month: "long", year: "numeric", timeZone: "UTC" });
  const runs = await prisma.splitExecution.findMany({ where: { createdAt: { gte: from, lt: to } }, include: { items: true } });
  const payments = await prisma.salaryPayment.findMany({ where: { createdAt: { gte: from, lt: to }, NOT: { providerReference: { startsWith: TEST_REF_PREFIX } } } });
  let sent = 0;
  for (const userId of new Set(runs.map((r) => r.userId))) {
    const items = runs.filter((r) => r.userId === userId).flatMap((r) => r.items);
    const sum = (f: (i: (typeof items)[number]) => boolean) => items.filter(f).reduce((s, i) => s + i.allocated, 0n);
    const summary: T.Summary = {
      salary: payments.filter((p) => p.userId === userId).reduce((s, p) => s + p.amount, 0n),
      toWallets: sum((i) => i.destinationType === "WALLET" && i.status === "ALLOCATED"),
      toBeneficiaries: sum((i) => i.destinationType === "BENEFICIARY" && i.status === "ALLOCATED"),
      skipped: items.filter((i) => i.status === "SKIPPED_INSUFFICIENT_FUNDS").length, failed: items.filter((i) => i.status === "FAILED").length,
    };
    if (await notify(prisma, { userId, dedupeKey: `summary:${userId}:${year}-${month}`, optional: "monthlySummary", build: (u) => T.monthlySummary(u.firstName, label, summary) })) sent++;
  }
  return { month: label, usersWithActivity: new Set(runs.map((r) => r.userId)).size, sent };
}
