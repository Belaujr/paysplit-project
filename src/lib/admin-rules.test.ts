import { describe, it, expect } from "vitest";
import { isTestReference, payInEligibility } from "./admin-rules";

describe("payInEligibility", () => {
  it("allows only verified users with a salary account", () => {
    expect(payInEligibility({ kycStatus: "APPROVED", accountNumber: "1234567890" })).toEqual({ eligible: true, reason: null });
  });
  it("explains why not", () => {
    expect(payInEligibility({ kycStatus: "PENDING_REVIEW", accountNumber: "1234567890" })).toEqual({ eligible: false, reason: "Not verified yet" });
    expect(payInEligibility({ kycStatus: "APPROVED", accountNumber: null })).toEqual({ eligible: false, reason: "No salary account yet" });
    expect(payInEligibility({ kycStatus: "NOT_STARTED", accountNumber: null }).eligible).toBe(false);
  });
});
it("recognises test references", () => {
  expect(isTestReference("admin_test_abc")).toBe(true);
  expect(isTestReference("T1234567890")).toBe(false);
});
