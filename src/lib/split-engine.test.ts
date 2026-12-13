import { describe, it, expect } from "vitest";
import { runSplit, SplitRuleInput } from "./split-engine";

const NAIRA = 100n; // kobo per naira
const rule = (o: Partial<SplitRuleInput> & { id: string }): SplitRuleInput => ({
  name: o.id, method: "FIXED", value: 1000n * NAIRA, priority: 1, createdAt: 1, ...o,
});

describe("runSplit", () => {
  it("allocates fixed rules and leaves the remainder", () => {
    const r = runSplit(
      [rule({ id: "rent", value: 200_000n * NAIRA, priority: 1 }),
       rule({ id: "save", value: 50_000n * NAIRA, priority: 2 })],
      { salaryAmount: 500_000n * NAIRA });
    expect(r.status).toBe("SUCCESSFUL");
    expect(r.totalAllocated).toBe(250_000n * NAIRA);
    expect(r.remainder).toBe(250_000n * NAIRA);
  });

  it("calculates percentages from the ORIGINAL salary, not what's left", () => {
    const r = runSplit(
      [rule({ id: "a", value: 200_000n * NAIRA, priority: 1 }),
       rule({ id: "b", method: "PERCENTAGE", value: 1000n, priority: 2 })], // 10%
      { salaryAmount: 500_000n * NAIRA });
    expect(r.allocations[1].requested).toBe(50_000n * NAIRA); // 10% of 500k, not of 300k
  });

  it("runs in priority order regardless of input order", () => {
    const r = runSplit([rule({ id: "low", priority: 5 }), rule({ id: "high", priority: 1 })],
      { salaryAmount: 100_000n * NAIRA });
    expect(r.allocations.map((a) => a.ruleId)).toEqual(["high", "low"]);
  });

  it("breaks priority ties by earlier createdAt", () => {
    const r = runSplit([rule({ id: "newer", priority: 1, createdAt: 200 }),
                        rule({ id: "older", priority: 1, createdAt: 100 })],
      { salaryAmount: 100_000n * NAIRA });
    expect(r.allocations[0].ruleId).toBe("older");
  });

  it("skips (never partially pays) a rule it cannot fully fund, then continues", () => {
    const r = runSplit(
      [rule({ id: "big", value: 80_000n * NAIRA, priority: 1 }),
       rule({ id: "too-much", value: 30_000n * NAIRA, priority: 2 }),
       rule({ id: "small", value: 10_000n * NAIRA, priority: 3 })],
      { salaryAmount: 100_000n * NAIRA });
    expect(r.status).toBe("PARTIALLY_COMPLETED");
    expect(r.allocations[1].status).toBe("SKIPPED_INSUFFICIENT_FUNDS");
    expect(r.allocations[1].allocated).toBe(0n);
    expect(r.allocations[1].available).toBe(20_000n * NAIRA);
    expect(r.allocations[2].status).toBe("ALLOCATED"); // later rule still runs
    expect(r.remainder).toBe(10_000n * NAIRA);
  });

  it("is FAILED when nothing can be allocated", () => {
    const r = runSplit([rule({ id: "x", value: 999_999n * NAIRA })], { salaryAmount: 1000n * NAIRA });
    expect(r.status).toBe("FAILED");
    expect(r.remainder).toBe(1000n * NAIRA);
  });

  it("reports NO_ACTIVE_RULES for an empty rule list", () => {
    const r = runSplit([], { salaryAmount: 1000n * NAIRA });
    expect(r.status).toBe("NO_ACTIVE_RULES");
    expect(r.remainder).toBe(1000n * NAIRA);
  });

  it("rounds percentages down so allocations never exceed funds", () => {
    // 33.33% of 100 kobo = 33.33 -> 33
    const r = runSplit([rule({ id: "p", method: "PERCENTAGE", value: 3333n })], { salaryAmount: 100n });
    expect(r.allocations[0].requested).toBe(33n);
    const three = runSplit(
      [1, 2, 3].map((i) => rule({ id: `p${i}`, method: "PERCENTAGE", value: 3333n, priority: i })),
      { salaryAmount: 100n });
    expect(three.totalAllocated + three.remainder).toBe(100n);
  });

  it("Run Now: uses less available funds but percentages still use the full salary", () => {
    const r = runSplit([rule({ id: "p", method: "PERCENTAGE", value: 5000n })], // 50%
      { salaryAmount: 100_000n * NAIRA, availableFunds: 30_000n * NAIRA });
    expect(r.allocations[0].requested).toBe(50_000n * NAIRA);
    expect(r.allocations[0].status).toBe("SKIPPED_INSUFFICIENT_FUNDS");
  });

  it("never lets totals exceed available funds", () => {
    const rules = Array.from({ length: 10 }, (_, i) =>
      rule({ id: `r${i}`, method: "PERCENTAGE", value: 3000n, priority: i + 1 }));
    const r = runSplit(rules, { salaryAmount: 777_777n });
    expect(r.totalAllocated).toBeLessThanOrEqual(777_777n);
    expect(r.totalAllocated + r.remainder).toBe(777_777n);
  });

  it("does not mutate its input", () => {
    const rules = [rule({ id: "b", priority: 2 }), rule({ id: "a", priority: 1 })];
    runSplit(rules, { salaryAmount: 100_000n * NAIRA });
    expect(rules.map((x) => x.id)).toEqual(["b", "a"]);
  });

  it("rejects invalid input", () => {
    expect(() => runSplit([], { salaryAmount: 0n })).toThrow();
    expect(() => runSplit([rule({ id: "x", method: "PERCENTAGE", value: 10_001n })], { salaryAmount: 100n })).toThrow();
    expect(() => runSplit([rule({ id: "x", priority: 11 })], { salaryAmount: 100n })).toThrow();
    expect(() => runSplit([rule({ id: "x", value: 0n })], { salaryAmount: 100n })).toThrow();
  });
});
