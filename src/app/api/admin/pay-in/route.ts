import { z } from "zod";
import crypto from "crypto";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/admin-auth";
import { TEST_REF_PREFIX, payInEligibility } from "@/lib/admin-rules";
import { ApiError, parseBody, route, toKobo } from "@/lib/api";
import { audit } from "@/lib/audit";
import { executionDetailView } from "@/lib/execution-view";
import { money } from "@/lib/money";
import { buildTestChargeSuccess, signPayload } from "@/lib/paystack";

export const runtime = "nodejs";
export const maxDuration = 60;
const Body = z.object({ userId: z.string().min(1), amountNaira: z.union([z.string(), z.number()]) });

/** Sends a SIGNED fake salary event to our own webhook, so it takes exactly the path a real Paystack event takes (FR-32). */
export const POST = route(async (req) => {
  const admin = await requireAdmin(req);
  const secret = process.env.PAYSTACK_SECRET_KEY ?? "";
  if (!secret.startsWith("sk_test_")) throw new ApiError("Test pay-ins only work with a Paystack TEST key.", 403); // never against live money
  const { userId, amountNaira } = await parseBody(req, Body);
  const amountKobo = toKobo(amountNaira);

  const user = await prisma.user.findFirst({ where: { id: userId, isAdmin: false }, include: { accounts: { where: { type: "SALARY" } } } });
  if (!user) throw new ApiError("User not found.", 404);
  const salary = user.accounts[0];
  const e = payInEligibility({ kycStatus: user.kycStatus, accountNumber: salary?.accountNumber ?? null });
  if (!e.eligible) throw new ApiError(`This user can't receive a test pay-in: ${e.reason?.toLowerCase()}.`, 422);

  const reference = `${TEST_REF_PREFIX}${crypto.randomUUID()}`;
  await prisma.adminPayIn.create({ data: { adminId: admin.adminId, userId, amount: amountKobo, reference } });
  const rawBody = JSON.stringify(buildTestChargeSuccess({ reference, amountKobo, customerCode: user.paystackCustomerCode, accountNumber: salary!.accountNumber }));
  const res = await fetch(`${process.env.APP_URL}/api/webhooks/paystack`, { method: "POST", headers: { "content-type": "application/json", "x-paystack-signature": signPayload(rawBody, secret) }, body: rawBody });
  await prisma.adminPayIn.update({ where: { reference }, data: { result: res.ok ? "CONFIRMED" : `FAILED_${res.status}` } });
  await audit(prisma, admin.adminId, "ADMIN_TEST_PAYIN", { type: "User", id: userId }, { reference, amountKobo: amountKobo.toString(), ok: res.ok });
  if (!res.ok) throw new ApiError("The salary event was rejected, so nothing was confirmed.", 502);

  const payment = await prisma.salaryPayment.findUnique({ where: { providerReference: reference }, include: { executions: { include: { items: { include: { payout: true } } } } } });
  const ex = payment?.executions[0];
  return { reference, received: !!payment, amount: money(amountKobo), execution: ex ? executionDetailView(ex) : null, note: payment && !ex ? "The salary was received, but no split ran (the user may have no active rules)." : null };
});
