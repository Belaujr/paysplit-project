import crypto from "crypto";

/** Dojah signs the RAW body with HMAC-SHA256 (hex) using the per-subscription webhook secret.
 *  This is NOT your Dojah API secret key. Header: x-dojah-signature. */
export function verifyDojahSignature(rawBody: string, signature: string | null, secret: string): boolean {
  if (!signature || !secret) return false;
  if (!/^[0-9a-fA-F]{64}$/.test(signature)) return false;
  const expected = crypto.createHmac("sha256", secret).update(rawBody).digest();
  const given = Buffer.from(signature, "hex");
  return given.length === expected.length && crypto.timingSafeEqual(given, expected);
}

export type KycStatusValue = "IN_PROGRESS" | "PENDING_REVIEW" | "ACTION_REQUIRED" | "APPROVED";

/**
 * Turns a Dojah kyc_widget webhook body into our KYC status.
 * Key rule from Dojah's docs: verification_status "Completed" means the session FINISHED, not that the user PASSED.
 * We approve only if the overall status and every step is true, AML is clear, and the selfie/liveness step passed (FR-05).
 * Anything else that "Completed" goes to PENDING_REVIEW (a human decides), never to APPROVED.
 */
export function evaluateKycResult(result: any): KycStatusValue | null {
  switch (result?.verification_status) {
    case "Ongoing":
      return "IN_PROGRESS";
    case "Pending":
      return "PENDING_REVIEW";
    case "Completed": {
      const steps = result.data && typeof result.data === "object" ? Object.values(result.data) : [];
      const checked = steps.filter((s: any) => s && typeof s === "object" && !Array.isArray(s) && "status" in s) as any[];
      const amlClear = !result.aml || result.aml.status !== false;
      const selfiePassed = result.data?.selfie?.status === true;
      const passed =
        result.status === true && amlClear && selfiePassed && checked.length > 0 && checked.every((s) => s.status === true);
      return passed ? "APPROVED" : "PENDING_REVIEW";
    }
    case "Failed":
      return "ACTION_REQUIRED"; // user can retry
    case "Abandoned":
      return "IN_PROGRESS"; // user can resume
    default:
      return null;
  }
}
