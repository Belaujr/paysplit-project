import { PrismaClient } from "@prisma/client";
import { isDemo } from "./demo";
import { PaystackError, paystackRequest } from "./paystack-client";
import { postTransaction } from "./ledger";
import { notifyTransferOutcome } from "./notification-service";
import { computeExecutionStatus, isDefinitiveRejection, normaliseTransferStatus } from "./payout-rules";

type Outcome = "success" | "failed" | "reversed";

/**
 * Applies a FINAL transfer result to the ledger. Used by both the Paystack webhook and the reconciliation job,
 * so it must be safe to call repeatedly and in any order.
 *
 *  success            -> pending ledger entries become SUCCESS, item becomes ALLOCATED
 *  failed/reversed    -> if never settled: entries become FAILED (funds return to the salary account)
 *                        if already settled: post a NEW reversing transaction (history is never overwritten, FR-27)
 *                     -> item becomes FAILED, so Run Now may retry the rule
 * A transfer that already failed/reversed never goes back to success. A SUCCESS can later be reversed.
 */
export async function applyTransferOutcome(
  prisma: PrismaClient,
  reference: string,
  outcome: Outcome,
  note?: string
): Promise<"APPLIED" | "NOOP" | "NOT_FOUND"> {
  const result = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "PayoutTransfer" WHERE reference = ${reference} FOR UPDATE`;
    const payout = await tx.payoutTransfer.findUnique({ where: { reference } });
    if (!payout) return "NOT_FOUND";
    if (["FAILED", "REVERSED"].includes(payout.status)) return "NOOP";
    if (outcome === "success" && payout.status === "SUCCESS") return "NOOP";

    const item = await tx.executionItem.findUniqueOrThrow({ where: { id: payout.executionItemId } });
    const ltx = item.ledgerTxId
      ? await tx.ledgerTransaction.findUnique({ where: { id: item.ledgerTxId }, include: { entries: true } })
      : null;
    if (!ltx) throw new Error(`No ledger transaction for payout ${reference}`);

    if (outcome === "success") {
      await tx.ledgerEntry.updateMany({ where: { transactionId: ltx.id }, data: { status: "SUCCESS" } });
      await tx.ledgerTransaction.update({ where: { id: ltx.id }, data: { status: "SUCCESS" } });
      await tx.executionItem.update({ where: { id: item.id }, data: { status: "ALLOCATED" } });
      await tx.payoutTransfer.update({ where: { id: payout.id }, data: { status: "SUCCESS", lastError: null } });
    } else {
      if (ltx.status === "SUCCESS") {
        // Money had settled out. Post the mirror image so the salary account gets it back.
        await postTransaction(tx, {
          reference: `reversal:${reference}`,
          type: "TRANSFER_REVERSAL",
          description: `Reversal: ${ltx.description}`,
          status: "SUCCESS",
          entries: ltx.entries.map((e) => ({ accountId: e.accountId, amount: -e.amount })),
        });
      } else {
        await tx.ledgerEntry.updateMany({ where: { transactionId: ltx.id }, data: { status: "FAILED" } });
        await tx.ledgerTransaction.update({ where: { id: ltx.id }, data: { status: "FAILED" } });
      }
      await tx.executionItem.update({ where: { id: item.id }, data: { status: "FAILED" } });
      await tx.payoutTransfer.update({
        where: { id: payout.id },
        data: { status: outcome === "failed" ? "FAILED" : "REVERSED", lastError: note ?? null },
      });
    }

    // Recompute the whole execution's status from its items.
    const siblings = await tx.executionItem.findMany({ where: { executionId: item.executionId }, select: { status: true } });
    await tx.splitExecution.update({
      where: { id: item.executionId },
      data: { status: computeExecutionStatus(siblings.map((s) => s.status)) },
    });
    return "APPLIED" as const;
  });
  if (result === "APPLIED") await notifyTransferOutcome(prisma, reference, outcome); // after the money has settled; never throws
  return result;
}

/** Sends one QUEUED payout to Paystack. Safe to call concurrently: only one caller can claim it. */
export async function submitPayout(prisma: PrismaClient, payoutId: string): Promise<void> {
  const claimed = await prisma.payoutTransfer.updateMany({
    where: { id: payoutId, status: "QUEUED" },
    data: { status: "SUBMITTING", attempts: { increment: 1 } },
  });
  if (claimed.count === 0) return;

  const payout = await prisma.payoutTransfer.findUniqueOrThrow({ where: { id: payoutId }, include: { beneficiary: true } });
  const b = payout.beneficiary;

  try {
    let recipientCode = b.recipientCode;
    if (!recipientCode) {
      const r = await paystackRequest("POST", "/transferrecipient", {
        type: "nuban", name: b.accountName ?? b.name, account_number: b.accountNumber, bank_code: b.bankCode, currency: "NGN",
      });
      recipientCode = r.data?.recipient_code;
      if (!recipientCode) throw new Error(`Unexpected recipient response: ${JSON.stringify(r)}`);
      await prisma.beneficiary.update({ where: { id: b.id }, data: { recipientCode } });
    }

    const res = await paystackRequest("POST", "/transfer", {
      source: "balance",
      amount: Number(payout.amount), // kobo
      recipient: recipientCode,
      reference: payout.reference, // same reference on every retry: Paystack won't pay twice
      reason: b.narration ?? "PaySplit salary split",
    });
    const status = normaliseTransferStatus(res.data?.status);
    const transferCode = res.data?.transfer_code ?? null;

    if (status === "success" || status === "failed" || status === "reversed") {
      await prisma.payoutTransfer.update({ where: { id: payout.id }, data: { transferCode } });
      await applyTransferOutcome(prisma, payout.reference, status);
    } else if (status === "otp") {
      // OTP approval is switched on for transfers. Money stays reserved; a human must finalise or disable OTP.
      // Guarded with status: "SUBMITTING" so a webhook that already finished this payout is never overwritten.
      await prisma.payoutTransfer.updateMany({
        where: { id: payout.id, status: "SUBMITTING" },
        data: { status: "NEEDS_ATTENTION", transferCode, lastError: "Paystack is waiting for OTP approval. Turn OTP off for transfers in your dashboard." },
      });
    } else {
      await prisma.payoutTransfer.updateMany({ where: { id: payout.id, status: "SUBMITTING" }, data: { status: "SUBMITTED", transferCode } });
    }
  } catch (e) {
    const message = e instanceof Error ? e.message : "Unknown error";
    // LOCAL TESTING ONLY: Paystack refuses payouts from a "Starter business". With DEV_FAKE_PAYOUTS=true (test key, never in production)
    // we pretend the transfer succeeded so receipts, history and balances can be tried. NO real money moves.
    const starterBlock = e instanceof PaystackError && /starter business|third party payouts/i.test(message);
    const simulate = (isDemo() || (process.env.DEV_FAKE_PAYOUTS === "true" && process.env.NODE_ENV !== "production")) && (process.env.PAYSTACK_SECRET_KEY ?? "").startsWith("sk_test_");
    if (starterBlock && simulate) {
      await prisma.payoutTransfer.updateMany({ where: { id: payout.id, status: "SUBMITTING" }, data: { transferCode: "SIMULATED" } });
      await applyTransferOutcome(prisma, payout.reference, "success");
      return;
    }
    if (e instanceof PaystackError && isDefinitiveRejection(e.status, message)) {
      await applyTransferOutcome(prisma, payout.reference, "failed", message); // release the funds
    } else {
      // Unknown whether Paystack received it. NEVER retry blindly: reconcile first.
      await prisma.payoutTransfer.updateMany({ where: { id: payout.id, status: "SUBMITTING" }, data: { status: "UNCERTAIN", lastError: message } });
    }
  }
}

/** Asks Paystack what really happened to a payout whose outcome we don't know. */
export async function reconcilePayout(prisma: PrismaClient, payoutId: string): Promise<void> {
  const payout = await prisma.payoutTransfer.findUnique({ where: { id: payoutId } });
  if (!payout || !["SUBMITTING", "SUBMITTED", "UNCERTAIN"].includes(payout.status)) return;

  try {
    const res = await paystackRequest("GET", `/transfer/verify/${encodeURIComponent(payout.reference)}`);
    const status = normaliseTransferStatus(res.data?.status);
    if (status === "success" || status === "failed" || status === "reversed") {
      await applyTransferOutcome(prisma, payout.reference, status);
    } else if (status === "otp") {
      await prisma.payoutTransfer.updateMany({
        where: { id: payout.id, status: { in: ["SUBMITTING", "SUBMITTED", "UNCERTAIN"] } },
        data: { status: "NEEDS_ATTENTION", lastError: "Waiting for OTP approval" },
      });
    } else {
      await prisma.payoutTransfer.updateMany({ where: { id: payout.id, status: { in: ["SUBMITTING", "UNCERTAIN"] } }, data: { status: "SUBMITTED" } });
    }
  } catch (e) {
    if (e instanceof PaystackError && e.status === 404) {
      // Paystack has never seen this reference, so it is safe to send again with the SAME reference.
      await prisma.payoutTransfer.updateMany({ where: { id: payout.id, status: { in: ["SUBMITTING", "UNCERTAIN"] } }, data: { status: "QUEUED" } });
    }
    // Any other error (network, 5xx): leave it as is and try again on the next run.
  }
}

/**
 * The payout "worker". Call it right after a split, and every few minutes from a scheduler.
 *  1. sends every QUEUED payout
 *  2. reconciles anything stuck: SUBMITTING/UNCERTAIN, or SUBMITTED for over 2 minutes with no webhook
 */
export async function processPayouts(prisma: PrismaClient, limit = 25): Promise<{ submitted: number; reconciled: number }> {
  const queued = await prisma.payoutTransfer.findMany({ where: { status: "QUEUED" }, orderBy: { createdAt: "asc" }, take: limit });
  for (const p of queued) await submitPayout(prisma, p.id);

  const staleBefore = new Date(Date.now() - 2 * 60_000);
  const stuck = await prisma.payoutTransfer.findMany({
    where: { status: { in: ["SUBMITTING", "SUBMITTED", "UNCERTAIN"] }, updatedAt: { lt: staleBefore } },
    orderBy: { updatedAt: "asc" },
    take: limit,
  });
  for (const p of stuck) await reconcilePayout(prisma, p.id);

  // Reconciliation may have re-queued some payouts: send those now.
  const requeued = await prisma.payoutTransfer.findMany({ where: { status: "QUEUED" }, take: limit });
  for (const p of requeued) await submitPayout(prisma, p.id);

  return { submitted: queued.length + requeued.length, reconciled: stuck.length };
}
