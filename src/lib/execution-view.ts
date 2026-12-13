import { Prisma } from "@prisma/client";
import { money } from "./money";

type Execution = Prisma.SplitExecutionGetPayload<{ include: { items: { include: { payout: true } } } }>;

/**
 * Presents one split execution (FR-20). Totals are derived from the items, so they stay correct when a
 * transfer later fails: failed money is released back, and shows up in `remainder`.
 */
export function executionView(e: Execution) {
  const sum = (pred: (i: Execution["items"][number]) => boolean) => e.items.filter(pred).reduce((s, i) => s + i.allocated, 0n);
  const toWallets = sum((i) => i.destinationType === "WALLET" && i.status === "ALLOCATED");
  const toBeneficiaries = sum((i) => i.destinationType === "BENEFICIARY" && i.status === "ALLOCATED");
  const pendingBeneficiaries = sum((i) => i.destinationType === "BENEFICIARY" && i.status === "PENDING");
  const released = sum((i) => i.status === "FAILED");

  return {
    id: e.id, date: e.createdAt, trigger: e.trigger, status: e.status,
    salaryAmount: money(e.salaryAmount),
    totalToWallets: money(toWallets),
    totalToBeneficiaries: money(toBeneficiaries),
    pendingToBeneficiaries: money(pendingBeneficiaries),
    remainder: money(e.remainder + released),
  };
}

export function executionDetailView(e: Execution) {
  return {
    ...executionView(e),
    items: [...e.items]
      .sort((a, b) => a.priority - b.priority)
      .map((i) => ({
        id: i.id, ruleName: i.ruleName, destinationType: i.destinationType, priority: i.priority,
        requested: money(i.requested), allocated: money(i.allocated), availableAtTurn: money(i.availableAtTurn),
        status: i.status,
        reason: i.status === "SKIPPED_INSUFFICIENT_FUNDS" ? "Insufficient funds" : null,
        transferStatus: i.payout?.status ?? null,
        transferError: i.payout && ["FAILED", "REVERSED", "NEEDS_ATTENTION"].includes(i.payout.status) ? i.payout.lastError : null,
      })),
  };
}
