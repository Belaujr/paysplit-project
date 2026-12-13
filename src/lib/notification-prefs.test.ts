import { describe, it, expect } from "vitest";
import { resolvePrefs } from "./notification-prefs";

describe("resolvePrefs", () => {
  it("defaults everything to on", () => {
    expect(resolvePrefs(null)).toEqual({ salaryReceived: true, transferReceipt: true, failedTransfer: true, monthlySummary: true });
    expect(resolvePrefs({})).toEqual(resolvePrefs(undefined));
  });
  it("respects explicit choices and ignores junk", () => {
    expect(resolvePrefs({ salaryReceived: false, monthlySummary: "no", extra: 1 })).toEqual({ salaryReceived: false, transferReceipt: true, failedTransfer: true, monthlySummary: true });
    expect(resolvePrefs("garbage")).toEqual(resolvePrefs(null));
  });
});
