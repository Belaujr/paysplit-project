import { Prisma, PrismaClient } from "@prisma/client";
import { evaluateKycResult } from "./dojah";
import { notifyKycResult } from "./notification-service";
import { provisionSalaryAccount } from "./virtual-account";

export type KycOutcome = "UPDATED" | "DUPLICATE" | "IGNORED";

/** Handles one verified Dojah kyc_widget webhook body. Idempotent per (reference_id, verification_status). */
export async function handleDojahKycResult(prisma: PrismaClient, result: any): Promise<KycOutcome> {
  const referenceId = result?.reference_id;
  const next = evaluateKycResult(result);
  if (typeof referenceId !== "string" || !next) return "IGNORED";

  // 1. Store the event once. Dojah documents no retry policy, but duplicates are still possible.
  const dedupeKey = `dojah:${referenceId}:${result.verification_status}`;
  let stored;
  try {
    stored = await prisma.webhookEvent.create({
      // Store only a summary: the full body contains ID numbers, face image links and addresses.
      data: {
        provider: "dojah", type: "kyc_widget", dedupeKey,
        payload: { reference_id: referenceId, verification_status: result.verification_status, status: result.status } as Prisma.InputJsonValue,
      },
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      stored = await prisma.webhookEvent.findUniqueOrThrow({ where: { dedupeKey } });
      if (stored.status === "PROCESSED" || stored.status === "IGNORED") return "DUPLICATE";
    } else throw e;
  }

  try {
    // 2. Which user launched this session?
    const session = await prisma.kycSession.findUnique({ where: { id: referenceId } });
    if (!session) {
      await prisma.webhookEvent.update({ where: { id: stored.id }, data: { status: "IGNORED", note: "Unknown reference_id" } });
      return "IGNORED";
    }

    // 3. Apply the transition, guarded so late or out-of-order events can't undo an approval.
    const user = await prisma.user.findUniqueOrThrow({ where: { id: session.userId } });
    const current = user.kycStatus;
    const allowed =
      current !== "APPROVED" &&
      (next !== "IN_PROGRESS" || ["NOT_STARTED", "ACTION_REQUIRED", "IN_PROGRESS"].includes(current));
    if (!allowed) {
      await prisma.webhookEvent.update({ where: { id: stored.id }, data: { status: "IGNORED", note: `Ignored ${next} while ${current}` } });
      return "IGNORED";
    }

    await prisma.user.update({ where: { id: user.id }, data: { kycStatus: next } });
    await notifyKycResult(prisma, user.id, referenceId, next);

    // 4. Approved -> give them their salary account. If Paystack fails, the user stays APPROVED and
    //    /api/kyc/status retries provisioning the next time they open the app.
    let note: string | null = null;
    if (next === "APPROVED") {
      try {
        await provisionSalaryAccount(prisma, user.id);
      } catch (e) {
        note = `Salary account not created yet: ${e instanceof Error ? e.message : "unknown error"}`;
      }
    }
    await prisma.webhookEvent.update({ where: { id: stored.id }, data: { status: "PROCESSED", note } });
    return "UPDATED";
  } catch (e) {
    await prisma.webhookEvent.update({
      where: { id: stored.id },
      data: { status: "FAILED", note: e instanceof Error ? e.message : "Unknown error" },
    });
    throw e;
  }
}
