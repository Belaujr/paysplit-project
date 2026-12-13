import { Prisma, PrismaClient } from "@prisma/client";
import { parseChargeSuccess } from "./paystack";
import { recordSalaryReceipt } from "./salary-service";
import { executeSplit, SplitError } from "./split-service";
import { applyTransferOutcome, processPayouts } from "./payout-service";
import { notifySalaryReceived } from "./notification-service";

export type WebhookOutcome = "PROCESSED" | "DUPLICATE" | "IGNORED";

/**
 * Handles one verified Paystack event. Safe to call repeatedly with the same event:
 *  - already PROCESSED  -> does nothing
 *  - stored but FAILED/RECEIVED (a previous attempt crashed) -> tries again
 * Throws on unexpected errors so the route returns 500 and Paystack retries later.
 */
export async function handlePaystackEvent(prisma: PrismaClient, event: any): Promise<WebhookOutcome> {
  const type = event?.event;
  if (type === "transfer.success" || type === "transfer.failed" || type === "transfer.reversed") {
    return handleTransferEvent(prisma, event);
  }
  if (type !== "charge.success") return "IGNORED";

  const charge = parseChargeSuccess(event);
  // Only credits to a dedicated virtual account count as salary.
  if (charge.channel !== "dedicated_nuban") return "IGNORED";

  const dedupeKey = `charge.success:${charge.reference}`;

  // 1. Store the event (unique dedupeKey), or find the one we stored before.
  let stored;
  try {
    stored = await prisma.webhookEvent.create({
      data: { provider: "paystack", type: event.event, dedupeKey, payload: event as Prisma.InputJsonValue },
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      stored = await prisma.webhookEvent.findUniqueOrThrow({ where: { dedupeKey } });
      if (stored.status === "PROCESSED" || stored.status === "IGNORED") return "DUPLICATE";
    } else throw e;
  }

  try {
    // 2. Which user owns this virtual account?
    const or: Prisma.UserWhereInput[] = [];
    if (charge.customerCode) or.push({ paystackCustomerCode: charge.customerCode });
    if (charge.receiverAccountNumber) or.push({ accounts: { some: { accountNumber: charge.receiverAccountNumber } } });
    const user = or.length ? await prisma.user.findFirst({ where: { OR: or } }) : null;

    if (!user) {
      // Retrying won't help. Park it for a human to look at.
      await prisma.webhookEvent.update({ where: { id: stored.id }, data: { status: "IGNORED", note: "No matching user" } });
      return "IGNORED";
    }

    // 3. Record the salary (idempotent), then try to split it.
    const { payment, duplicate } = await recordSalaryReceipt(prisma, {
      userId: user.id, amount: charge.amountKobo, providerReference: charge.reference,
    });

    if (!duplicate) await notifySalaryReceived(prisma, payment.id); // never throws; an email problem can't undo a salary
    let note: string | null = null;
    try {
      await executeSplit(prisma, { salaryPaymentId: payment.id, trigger: "AUTO" });
      // Send the beneficiary transfers now. If this fails, the cron job picks them up later; the salary is already safe.
      await processPayouts(prisma).catch((err) => console.error("processPayouts failed", err));
    } catch (e) {
      // Expected business refusals (e.g. KYC not approved, no funds): salary stays in the salary account.
      if (e instanceof SplitError) note = `Split not run: ${e.message}`;
      else throw e;
    }

    await prisma.webhookEvent.update({ where: { id: stored.id }, data: { status: "PROCESSED", note } });
    return "PROCESSED";
  } catch (e) {
    await prisma.webhookEvent.update({
      where: { id: stored.id },
      data: { status: "FAILED", note: e instanceof Error ? e.message : "Unknown error" },
    });
    throw e;
  }
}

/** transfer.success / transfer.failed / transfer.reversed from Paystack. */
async function handleTransferEvent(prisma: PrismaClient, event: any): Promise<WebhookOutcome> {
  const reference = event?.data?.reference;
  if (typeof reference !== "string") return "IGNORED";
  const outcome = event.event.replace("transfer.", "") as "success" | "failed" | "reversed";
  const dedupeKey = `${event.event}:${reference}`;

  let stored;
  try {
    stored = await prisma.webhookEvent.create({
      data: { provider: "paystack", type: event.event, dedupeKey, payload: event as Prisma.InputJsonValue },
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      stored = await prisma.webhookEvent.findUniqueOrThrow({ where: { dedupeKey } });
      if (stored.status === "PROCESSED" || stored.status === "IGNORED") return "DUPLICATE";
    } else throw e;
  }

  try {
    const result = await applyTransferOutcome(prisma, reference, outcome, event.data?.reason);
    await prisma.webhookEvent.update({
      where: { id: stored.id },
      data: result === "NOT_FOUND" ? { status: "IGNORED", note: "No payout with this reference" } : { status: "PROCESSED" },
    });
    return result === "NOT_FOUND" ? "IGNORED" : "PROCESSED";
  } catch (e) {
    await prisma.webhookEvent.update({ where: { id: stored.id }, data: { status: "FAILED", note: e instanceof Error ? e.message : "Unknown error" } });
    throw e;
  }
}
