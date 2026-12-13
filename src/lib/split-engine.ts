// Pure split engine: no database, no network, no UI.
// All money is BigInt kobo (₦1 = 100n). Percentages are basis points (10% = 1000n).

export type AllocationMethod = "FIXED" | "PERCENTAGE";

export interface SplitRuleInput {
  id: string;
  name: string;
  method: AllocationMethod;
  value: bigint; // kobo for FIXED, basis points for PERCENTAGE
  priority: number; // 1 = highest
  createdAt: number; // ms timestamp, used as tie-breaker
}

export type AllocationStatus = "ALLOCATED" | "SKIPPED_INSUFFICIENT_FUNDS";

export interface AllocationResult {
  ruleId: string;
  priority: number;
  requested: bigint;
  available: bigint; // funds left when this rule's turn came
  allocated: bigint; // 0n if skipped
  status: AllocationStatus;
}

export type SplitStatus = "SUCCESSFUL" | "PARTIALLY_COMPLETED" | "FAILED" | "NO_ACTIVE_RULES";

export interface SplitResult {
  allocations: AllocationResult[];
  totalAllocated: bigint;
  remainder: bigint;
  status: SplitStatus;
}

export interface SplitOptions {
  /** The original confirmed salary. Percentages are calculated from this (FR-15). */
  salaryAmount: bigint;
  /** Funds actually free to distribute. Defaults to salaryAmount. Run Now may pass less. */
  availableFunds?: bigint;
}

const BPS_DENOMINATOR = 10_000n;

export function calculateRequested(rule: SplitRuleInput, salaryAmount: bigint): bigint {
  if (rule.method === "FIXED") return rule.value;
  // BigInt division truncates (floors), so rounding can never over-allocate.
  return (salaryAmount * rule.value) / BPS_DENOMINATOR;
}

function validate(rules: SplitRuleInput[], salaryAmount: bigint, availableFunds: bigint) {
  if (salaryAmount <= 0n) throw new Error("salaryAmount must be positive");
  if (availableFunds < 0n) throw new Error("availableFunds cannot be negative");
  if (availableFunds > salaryAmount) throw new Error("availableFunds cannot exceed salaryAmount");
  for (const r of rules) {
    if (r.value <= 0n) throw new Error(`Rule ${r.id}: value must be positive`);
    if (r.method === "PERCENTAGE" && r.value > BPS_DENOMINATOR)
      throw new Error(`Rule ${r.id}: percentage cannot exceed 100%`);
    if (!Number.isInteger(r.priority) || r.priority < 1 || r.priority > 10)
      throw new Error(`Rule ${r.id}: priority must be an integer from 1 to 10`);
  }
}

export function runSplit(rules: SplitRuleInput[], options: SplitOptions): SplitResult {
  const { salaryAmount } = options;
  const startingFunds = options.availableFunds ?? salaryAmount;
  validate(rules, salaryAmount, startingFunds);

  if (rules.length === 0) {
    return { allocations: [], totalAllocated: 0n, remainder: startingFunds, status: "NO_ACTIVE_RULES" };
  }

  // Priority ascending; ties -> earlier created first; final tie -> id (so results are deterministic).
  const ordered = [...rules].sort(
    (a, b) => a.priority - b.priority || a.createdAt - b.createdAt || a.id.localeCompare(b.id)
  );

  let remaining = startingFunds;
  const allocations: AllocationResult[] = [];

  for (const rule of ordered) {
    const requested = calculateRequested(rule, salaryAmount);
    // All-or-nothing: no partial fulfilment (FR-19).
    if (requested > 0n && requested <= remaining) {
      remaining -= requested;
      allocations.push({
        ruleId: rule.id, priority: rule.priority, requested,
        available: remaining + requested, allocated: requested, status: "ALLOCATED",
      });
    } else {
      allocations.push({
        ruleId: rule.id, priority: rule.priority, requested,
        available: remaining, allocated: 0n, status: "SKIPPED_INSUFFICIENT_FUNDS",
      });
    }
  }

  const allocatedCount = allocations.filter((a) => a.status === "ALLOCATED").length;
  const status: SplitStatus =
    allocatedCount === allocations.length ? "SUCCESSFUL"
    : allocatedCount === 0 ? "FAILED"
    : "PARTIALLY_COMPLETED";

  return { allocations, totalAllocated: startingFunds - remaining, remainder: remaining, status };
}
