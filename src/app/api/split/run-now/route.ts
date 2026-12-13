import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { ApiError, parseBody, route } from "@/lib/api";
import { money } from "@/lib/money";
import { executeSplit, previewRunNow } from "@/lib/split-service";
import { processPayouts } from "@/lib/payout-service";
import { executionDetailView } from "@/lib/execution-view";

export const runtime = "nodejs";
export const maxDuration = 60;

/** Review screen: what Run Now would do right now. Moves no money. */
export const GET = route(async (req) => {
  const user = await requireUser(req);
  const p = await previewRunNow(prisma, user.id);
  if (!p) return Response.json({ available: false, message: "There are no unallocated salary funds with active rules to run." });
  return {
    available: true,
    salaryPaymentId: p.salaryPaymentId,
    salaryAmount: money(p.salaryAmount),
    availableFunds: money(p.availableFunds),
    remainderAfter: money(p.remainder),
    allocations: p.allocations.map((a) => ({
      ruleId: a.ruleId, ruleName: a.ruleName, destinationType: a.destinationType, priority: a.priority,
      requested: money(a.requested), willAllocate: money(a.allocated),
      outcome: a.status === "ALLOCATED" ? "WILL_ALLOCATE" : "WILL_SKIP_INSUFFICIENT_FUNDS",
    })),
  };
});

const Body = z.object({ salaryPaymentId: z.string().min(1), confirm: z.literal(true) });

export const POST = route(async (req) => {
  const user = await requireUser(req);
  const { salaryPaymentId } = await parseBody(req, Body);

  // The payment must belong to the caller. Never trust an id from the client.
  const payment = await prisma.salaryPayment.findFirst({ where: { id: salaryPaymentId, userId: user.id } });
  if (!payment) throw new ApiError("Salary payment not found.", 404);

  const { execution } = await executeSplit(prisma, { salaryPaymentId, trigger: "MANUAL" }); // recorded as MANUAL, separate from AUTO
  await processPayouts(prisma).catch((e) => console.error("processPayouts failed", e)); // the cron job is the safety net

  const full = await prisma.splitExecution.findUniqueOrThrow({
    where: { id: execution.id },
    include: { items: { include: { payout: true } } },
  });
  return executionDetailView(full);
});
