import { describe, it, expect } from "vitest";
import crypto from "crypto";
import { verifyDojahSignature, evaluateKycResult } from "./dojah";

const SECRET = "whsec_test";
const sign = (b: string, s = SECRET) => crypto.createHmac("sha256", s).update(b).digest("hex");

describe("verifyDojahSignature", () => {
  const body = '{"reference_id":"kyc_1","verification_status":"Completed"}';
  it("accepts a valid signature", () => expect(verifyDojahSignature(body, sign(body), SECRET)).toBe(true));
  it("rejects tampered body, wrong secret, missing or malformed signature", () => {
    expect(verifyDojahSignature(body + " ", sign(body), SECRET)).toBe(false);
    expect(verifyDojahSignature(body, sign(body, "other"), SECRET)).toBe(false);
    expect(verifyDojahSignature(body, null, SECRET)).toBe(false);
    expect(verifyDojahSignature(body, "zzz", SECRET)).toBe(false);
  });
});

const passing = () => ({
  verification_status: "Completed", status: true, aml: { status: true },
  data: { id: { status: true }, selfie: { status: true }, index: { status: true, data: {} }, additional_document: [] },
});

describe("evaluateKycResult", () => {
  it("approves only when everything passed", () => expect(evaluateKycResult(passing())).toBe("APPROVED"));
  it("Completed is NOT approved if top-level status is false", () => {
    expect(evaluateKycResult({ ...passing(), status: false })).toBe("PENDING_REVIEW");
  });
  it("Completed is NOT approved if any step failed", () => {
    const r = passing(); r.data.id.status = false;
    expect(evaluateKycResult(r)).toBe("PENDING_REVIEW");
  });
  it("Completed is NOT approved if AML failed", () => {
    expect(evaluateKycResult({ ...passing(), aml: { status: false } })).toBe("PENDING_REVIEW");
  });
  it("Completed is NOT approved without a passed selfie/liveness step", () => {
    const r = passing(); delete (r.data as any).selfie;
    expect(evaluateKycResult(r)).toBe("PENDING_REVIEW");
  });
  it("ignores steps without a status (e.g. additional_document)", () => {
    expect(evaluateKycResult(passing())).toBe("APPROVED"); // passing() includes additional_document: []
  });
  it("maps the other statuses", () => {
    expect(evaluateKycResult({ verification_status: "Ongoing" })).toBe("IN_PROGRESS");
    expect(evaluateKycResult({ verification_status: "Pending" })).toBe("PENDING_REVIEW");
    expect(evaluateKycResult({ verification_status: "Failed" })).toBe("ACTION_REQUIRED");
    expect(evaluateKycResult({ verification_status: "Abandoned" })).toBe("IN_PROGRESS");
  });
  it("returns null for unknown or malformed input", () => {
    expect(evaluateKycResult({ verification_status: "Weird" })).toBeNull();
    expect(evaluateKycResult(null)).toBeNull();
  });
});
