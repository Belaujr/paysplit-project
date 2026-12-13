/**
 * DEMO MODE: for assessments and demos where other people need to try every feature without real money or real provider approval.
 * Switched on with DEMO_MODE="true", and it ONLY works when the Paystack key is a TEST key (sk_test_...). With a live key it stays off.
 * What it changes:
 *  - verification codes and reset links are shown on screen (no email service needed)
 *  - identity verification can be skipped with one click
 *  - salary accounts and beneficiary payouts are SIMULATED if Paystack refuses them (new accounts do)
 * Never turn it on for real customers.
 */
export const isTestKey = () => (process.env.PAYSTACK_SECRET_KEY ?? "").startsWith("sk_test_");
export const isDemo = () => process.env.DEMO_MODE === "true" && isTestKey();
