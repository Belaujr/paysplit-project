import { describe, it, expect } from "vitest";
import { signPayload, verifySignature, parseChargeSuccess, buildTestChargeSuccess } from "./paystack";

const SECRET = "sk_test_abc";

describe("signature", () => {
  const body = JSON.stringify({ event: "charge.success", data: { reference: "r1", amount: 100 } });
  it("accepts a correct signature", () => {
    expect(verifySignature(body, signPayload(body, SECRET), SECRET)).toBe(true);
  });
  it("rejects a tampered body", () => {
    expect(verifySignature(body + " ", signPayload(body, SECRET), SECRET)).toBe(false);
  });
  it("rejects a wrong secret, missing or short signature", () => {
    expect(verifySignature(body, signPayload(body, "other"), SECRET)).toBe(false);
    expect(verifySignature(body, null, SECRET)).toBe(false);
    expect(verifySignature(body, "abc", SECRET)).toBe(false);
  });
});

describe("parseChargeSuccess", () => {
  it("round-trips the test payload builder", () => {
    const ev = buildTestChargeSuccess({ reference: "r1", amountKobo: 50_000_00n, customerCode: "CUS_x", accountNumber: "1234567890" });
    expect(parseChargeSuccess(ev)).toEqual({
      reference: "r1", amountKobo: 5_000_000n, customerCode: "CUS_x", receiverAccountNumber: "1234567890", channel: "dedicated_nuban",
    });
  });
  it("rejects bad payloads", () => {
    expect(() => parseChargeSuccess({})).toThrow();
    expect(() => parseChargeSuccess({ data: { reference: "r", amount: 10.5 } })).toThrow();
    expect(() => parseChargeSuccess({ data: { reference: "r", amount: -5 } })).toThrow();
    expect(() => parseChargeSuccess({ data: { amount: 5 } })).toThrow();
  });
});
