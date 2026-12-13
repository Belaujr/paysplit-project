// Pure decision helpers for payouts (no database, no network) so they can be unit tested.

/** After an itemised split, what is the overall execution status? Pending beats everything (FR-19). */
export function computeExecutionStatus(
  itemStatuses: string[]
): "SUCCESSFUL" | "PARTIALLY_COMPLETED" | "FAILED" | "PENDING" {
  if (itemStatuses.includes("PENDING")) return "PENDING";
  const allocated = itemStatuses.filter((s) => s === "ALLOCATED").length;
  if (itemStatuses.length > 0 && allocated === itemStatuses.length) return "SUCCESSFUL";
  if (allocated === 0) return "FAILED";
  return "PARTIALLY_COMPLETED";
}

/**
 * Did Paystack DEFINITELY refuse this request (so nothing was sent and the funds can be released)?
 * 4xx = our request was refused. Timeouts, network errors, 5xx and 429 are UNCERTAIN: the transfer may exist,
 * so we must verify before ever retrying (FR-28). A "duplicate reference" error means it already exists -> verify.
 */
export function isDefinitiveRejection(httpStatus: number, message: string): boolean {
  if (httpStatus < 400 || httpStatus >= 500 || httpStatus === 429) return false;
  if (/reference/i.test(message) && /(duplicate|already|exist)/i.test(message)) return false;
  return true;
}

export type NormalisedTransferStatus = "success" | "failed" | "reversed" | "otp" | "inflight";

export function normaliseTransferStatus(status: unknown): NormalisedTransferStatus {
  switch (status) {
    case "success": return "success";
    case "failed": return "failed";
    case "reversed": return "reversed";
    case "otp": return "otp";
    default: return "inflight"; // pending, received, processing, queued, anything unknown: keep waiting
  }
}

export const maskAccountNumber = (n: string) => (n.length <= 4 ? n : "*".repeat(n.length - 4) + n.slice(-4));
