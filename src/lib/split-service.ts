import crypto from "crypto";
import { Prisma, PrismaClient, ExecutionTrigger, ItemStatus } from "@prisma/client";
import { runSplit, SplitRuleInput } from "./split-engine";
import { getAvailableBalance, getExternalAccountId, postTransaction } from "./ledger";

export class SplitError extends Error {}

export type Tx = Prisma.TransactionClient;

type Db = Tx | PrismaClient;

/**
 * Read-only: decides what a run WOULD do right now. executeSplit uses it inside its locked transaction,
 * and the Run Now preview uses it without writing anything.
 */
export async function planSplit(
  db: Db,
  payment: { id: string; userId: string; amount: bigint },
  trigger: ExecutionTrigger
) {
  // What has already been committed for this payment? (failed items are not committed, so they can be retried)
  const committed = await db.executionItem.findMany({
    where: { execution: { salaryPaymentId: payment.id }, status: { in: ["ALLOCATED", "PENDING"] } },
    select: { ruleId: true, allocated: true },
  });
  const alreadyAllocated = committed.reduce((sum, i) => sum + i.allocated, 0n);
  const fulfilledRuleIds = new Set(committed.map((i) => i.ruleId).filter(Boolean) as string[]);

  const salaryAccount = await db.account.findFirstOrThrow({ where: { userId: payment.userId, type: "SALARY" } });
  const unallocated = payment.amount - alreadyAllocated;
  const balance = await getAvailableBalance(db, salaryAccount.id);
  const availableFunds = unallocated < balance ? unallocated : balance;
  if (availableFunds <= 0n) throw new SplitError("No unallocated salary funds available");

  const activeRules = await db.splitRule.findMany({
    where: { userId: payment.userId, status: "ACTIVE" },
    include: { wallet: true, beneficiary: true },
  });
  // A rule pays out once per salary payment, so a rule already allocated is not run again.
  const runnable = activeRules.filter((r) => !fulfilledRuleIds.has(r.id));
  if (trigger === "MANUAL" && runnable.length === 0) throw new SplitError("No eligible rules to run");

  const engineRules: SplitRuleInput[] = runnable.map((r) => ({
    id: r.id, name: r.name, method: r.method, value: r.value,
    priority: r.priority, createdAt: r.createdAt.getTime(),
  }));
  const result = runSplit(engineRules, { salaryAmount: payment.amount, availableFunds });
  return { runnable, result, availableFunds, salaryAccountId: salaryAccount.id };
}

/** What Run Now would do, for the confirmation screen (FR-18). Finds the most recent salary with funds left to allocate. */
export async function previewRunNow(prisma: PrismaClient, userId: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  if (user.kycStatus !== "APPROVED") throw new SplitError("KYC approval is required before splitting");

  const payments = await prisma.salaryPayment.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 5 });
  for (const payment of payments) {
    try {
      const plan = await planSplit(prisma, payment, "MANUAL");
      return {
        salaryPaymentId: payment.id,
        salaryAmount: payment.amount,
        availableFunds: plan.availableFunds,
        remainder: plan.result.remainder,
        allocations: plan.result.allocations.map((a) => {
          const rule = plan.runnable.find((r) => r.id === a.ruleId)!;
          return { ...a, ruleName: rule.name, destinationType: rule.walletId ? "WALLET" : "BENEFICIARY" };
        }),
      };
    } catch (e) {
      if (!(e instanceof SplitError)) throw e; // this payment has nothing to run; try an older one
    }
  }
  return null;
}


/**
 * Executes the user's ACTIVE rules against one confirmed salary payment.
 *
 * Safety:
 *  1. Locks the SalaryPayment row (SELECT ... FOR UPDATE) so two runs for the same salary queue up.
 *  2. AUTO runs carry dedupeKey "auto:<paymentId>" (unique) so the same salary can't auto-split twice.
 *  3. A rule that already ALLOCATED/PENDING for this payment is not run again (so Run Now can't pay it twice).
 *  4. Funds = salary - already allocated, capped by the salary account's real available balance.
 */
export async function executeSplit(
  prisma: PrismaClient,
  input: { salaryPaymentId: string; trigger: ExecutionTrigger }
) {
  const { salaryPaymentId, trigger } = input;

  return prisma.$transaction(async (tx) => {
    // 1. Lock
    await tx.$queryRaw`SELECT id FROM "SalaryPayment" WHERE id = ${salaryPaymentId} FOR UPDATE`;

    const payment = await tx.salaryPayment.findUnique({
      where: { id: salaryPaymentId },
      include: { user: true },
    });
    if (!payment) throw new SplitError("Salary payment not found");

    // FR-06: backend eligibility check. Never rely on the UI for this.
    if (payment.user.kycStatus !== "APPROVED") throw new SplitError("KYC approval is required before splitting");

    // 2. Idempotent auto-run
    const dedupeKey = trigger === "AUTO" ? `auto:${salaryPaymentId}` : null;
    if (dedupeKey) {
      const existing = await tx.splitExecution.findUnique({ where: { dedupeKey }, include: { items: true } });
      if (existing) return { execution: existing, duplicate: true };
    }

    // 3 + 4. Work out what can still be allocated and which rules should run (shared with the Run Now preview).
    const { runnable, result, salaryAccountId } = await planSplit(tx, payment, trigger);

    // 5. Save the execution and move the money
    const execution = await tx.splitExecution.create({
      data: {
        userId: payment.userId, salaryPaymentId, trigger, dedupeKey,
        status: "SUCCESSFUL", // corrected below once items are known
        salaryAmount: payment.amount, totalAllocated: result.totalAllocated, remainder: result.remainder,
      },
    });

    const externalId = await getExternalAccountId(tx);
    let anyPending = false;

    for (const a of result.allocations) {
      const rule = runnable.find((r) => r.id === a.ruleId)!;
      const isWallet = rule.walletId !== null;
      let itemStatus: ItemStatus = "SKIPPED_INSUFFICIENT_FUNDS";
      let ledgerTxId: string | undefined;

      if (a.status === "ALLOCATED") {
        // Wallet moves are internal and settle immediately.
        // Beneficiary moves are external: PENDING until Paystack confirms (see payout-service.ts).
        itemStatus = isWallet ? "ALLOCATED" : "PENDING";
        if (!isWallet) anyPending = true;

        const { transaction } = await postTransaction(tx, {
          reference: `split:${execution.id}:${rule.id}`,
          type: isWallet ? "WALLET_ALLOCATION" : "BENEFICIARY_TRANSFER",
          description: `${rule.name}`,
          status: isWallet ? "SUCCESS" : "PENDING",
          entries: [
            { accountId: salaryAccountId, amount: -a.allocated },
            { accountId: isWallet ? rule.wallet!.accountId : externalId, amount: a.allocated },
          ],
        });
        ledgerTxId = transaction.id;
      }

      const item = await tx.executionItem.create({
        data: {
          executionId: execution.id, ruleId: rule.id, ruleName: rule.name,
          destinationType: isWallet ? "WALLET" : "BENEFICIARY",
          destinationId: (isWallet ? rule.walletId : rule.beneficiaryId)!,
          priority: a.priority, requested: a.requested, availableAtTurn: a.available,
          allocated: a.allocated, status: itemStatus, ledgerTxId,
        },
      });

      // Beneficiary money leaves through Paystack. One payout per item; its unique reference is the idempotency key.
      if (a.status === "ALLOCATED" && !isWallet) {
        await tx.payoutTransfer.create({
          data: {
            executionItemId: item.id, beneficiaryId: rule.beneficiaryId!, amount: a.allocated,
            reference: `psp_${crypto.randomUUID()}`, // lowercase letters, digits, _ and - as Paystack requires
          },
        });
      }
    }

    const finalStatus = anyPending && result.status !== "FAILED" ? "PENDING" : result.status;
    const final = await tx.splitExecution.update({
      where: { id: execution.id },
      data: { status: finalStatus },
      include: { items: true },
    });
    return { execution: final, duplicate: false };
  });
}
