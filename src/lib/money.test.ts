import { describe, it, expect } from "vitest";
import { nairaToKobo, percentToBps, formatKobo, formatBps, money, jsonSafe } from "./money";
import { nextExpectedSalaryDate } from "./salary-date";

describe("nairaToKobo", () => {
  it("converts exactly", () => {
    expect(nairaToKobo("1500")).toBe(150_000n);
    expect(nairaToKobo("1500.5")).toBe(150_050n);
    expect(nairaToKobo(1500.55)).toBe(150_055n);
    expect(nairaToKobo("0.01")).toBe(1n);
  });
  it("rejects bad input", () => {
    for (const bad of ["", "abc", "-5", "0", "0.00", "1.234", "1e5", "1,000", "99999999999999"]) {
      expect(() => nairaToKobo(bad)).toThrow();
    }
    expect(() => nairaToKobo(0.1 + 0.2)).toThrow(); // 0.30000000000000004: too many decimals
  });
});

describe("percentToBps", () => {
  it("converts", () => {
    expect(percentToBps("10")).toBe(1000n);
    expect(percentToBps(12.5)).toBe(1250n);
    expect(percentToBps("100")).toBe(10_000n);
    expect(percentToBps("0.01")).toBe(1n);
  });
  it("rejects out of range or malformed", () => {
    for (const bad of ["0", "100.01", "101", "-1", "5.555", "abc"]) expect(() => percentToBps(bad)).toThrow();
  });
});

describe("formatting", () => {
  it("formats kobo and bps", () => {
    expect(formatKobo(150_050n)).toBe("1500.50");
    expect(formatKobo(5n)).toBe("0.05");
    expect(formatKobo(-250n)).toBe("-2.50");
    expect(formatBps(1250n)).toBe("12.50");
    expect(money(100n)).toEqual({ kobo: "100", naira: "1.00" });
  });
  it("serialises BigInt safely", () => {
    expect(jsonSafe({ a: 5n, b: [1n] })).toEqual({ a: "5", b: ["1"] });
  });
});

describe("nextExpectedSalaryDate", () => {
  const d = (s: string) => new Date(s + "T10:00:00Z");
  it("returns this month if the day hasn't passed (today counts)", () => {
    expect(nextExpectedSalaryDate(25, d("2026-12-09"))).toBe("2026-12-25");
    expect(nextExpectedSalaryDate(9, d("2026-12-09"))).toBe("2026-12-09");
  });
  it("rolls to next month once passed, including across the year end", () => {
    expect(nextExpectedSalaryDate(5, d("2026-12-09"))).toBe("2027-01-05");
    expect(nextExpectedSalaryDate(5, d("2026-03-09"))).toBe("2026-04-05");
  });
  it("uses the last day of short months", () => {
    expect(nextExpectedSalaryDate(31, d("2026-06-10"))).toBe("2026-06-30");
    expect(nextExpectedSalaryDate(30, d("2027-02-10"))).toBe("2027-02-28");
    expect(nextExpectedSalaryDate(31, d("2028-02-10"))).toBe("2028-02-29"); // leap year
    expect(nextExpectedSalaryDate(31, d("2026-01-31"))).toBe("2026-01-31");
    expect(nextExpectedSalaryDate(31, d("2026-04-30"))).toBe("2026-04-30");
  });
  it("rolls into a short month correctly", () => {
    expect(nextExpectedSalaryDate(30, d("2027-01-31"))).toBe("2027-02-28");
  });
  it("rejects invalid days", () => {
    expect(() => nextExpectedSalaryDate(0)).toThrow();
    expect(() => nextExpectedSalaryDate(32)).toThrow();
  });
  it("uses Lagos time near midnight", () => {
    // 23:30 UTC on 9 Dec is already 00:30 on 10 Dec in Lagos
    expect(nextExpectedSalaryDate(9, new Date("2026-12-09T23:30:00Z"))).toBe("2027-01-09");
  });
});
