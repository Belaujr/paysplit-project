/** Only a verified user with a provisioned salary account can receive an admin test pay-in (FR-30, FR-32).
 *  Returns the reason so the screen can say WHY someone can't be selected. */
export function payInEligibility(u: { kycStatus: string; accountNumber: string | null }): { eligible: boolean; reason: string | null } {
  if (u.kycStatus !== "APPROVED") return { eligible: false, reason: "Not verified yet" };
  if (!u.accountNumber) return { eligible: false, reason: "No salary account yet" };
  return { eligible: true, reason: null };
}

/** Test pay-ins use references starting with this, so they are never counted as real salary (FR-32). */
export const TEST_REF_PREFIX = "admin_test_";
export const isTestReference = (ref: string) => ref.startsWith(TEST_REF_PREFIX);
