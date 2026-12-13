import { describe, it, expect } from "vitest";
import { computeExecutionStatus, isDefinitiveRejection, normaliseTransferStatus, maskAccountNumber } from "./payout-rules";

describe("computeExecutionStatus", () => {
  it("PENDING wins while any transfer is unconfirmed", () => {
    expect(computeExecutionStatus(["ALLOCATED", "PENDING", "SKIPPED_INSUFFICIENT_FUNDS"])).toBe("PENDING");
  });
  it("SUCCESSFUL when everything allocated", () => expect(computeExecutionStatus(["ALLOCATED", "ALLOCATED"])).toBe("SUCCESSFUL"));
  it("PARTIALLY_COMPLETED when some are skipped or failed", () => {
    expect(computeExecutionStatus(["ALLOCATED", "SKIPPED_INSUFFICIENT_FUNDS"])).toBe("PARTIALLY_COMPLETED");
    expect(computeExecutionStatus(["ALLOCATED", "FAILED"])).toBe("PARTIALLY_COMPLETED");
  });
  it("FAILED when nothing was allocated", () => {
    expect(computeExecutionStatus(["FAILED"])).toBe("FAILED");
    expect(computeExecutionStatus(["SKIPPED_INSUFFICIENT_FUNDS", "FAILED"])).toBe("FAILED");
  });
});

describe("isDefinitiveRejection", () => {
  it("treats ordinary 4xx as a definite refusal", () => {
    expect(isDefinitiveRejection(400, "Your balance is not enough to fulfil this request")).toBe(true);
    expect(isDefinitiveRejection(422, "Invalid recipient")).toBe(true);
  });
  it("treats timeouts, 5xx, 429 and duplicate references as UNCERTAIN", () => {
    expect(isDefinitiveRejection(500, "Internal error")).toBe(false);
    expect(isDefinitiveRejection(503, "")).toBe(false);
    expect(isDefinitiveRejection(429, "Too many requests")).toBe(false);
    expect(isDefinitiveRejection(400, "Transfer reference already exists")).toBe(false);
    expect(isDefinitiveRejection(0, "network")).toBe(false);
  });
});

describe("normaliseTransferStatus", () => {
  it("maps known and unknown values", () => {
    expect(normaliseTransferStatus("success")).toBe("success");
    expect(normaliseTransferStatus("failed")).toBe("failed");
    expect(normaliseTransferStatus("reversed")).toBe("reversed");
    expect(normaliseTransferStatus("otp")).toBe("otp");
    expect(normaliseTransferStatus("pending")).toBe("inflight");
    expect(normaliseTransferStatus(undefined)).toBe("inflight");
  });
});

it("masks account numbers", () => {
  expect(maskAccountNumber("1000000001")).toBe("******0001");
  expect(maskAccountNumber("12")).toBe("12");
});
