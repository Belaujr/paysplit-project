import { Prisma, PrismaClient } from "@prisma/client";
import { getExternalAccountId, postTransaction } from "./ledger";

/**
 * Called when Paystack tells us salary arrived (charge.success), or by the admin test pay-in.
 * Safe to call many times with the same providerReference: only the first call changes anything.
 */
export async function recordSalaryReceipt(
  prisma: PrismaClient,
  input: { userId: string; amount: bigint; providerReference: string }
) {
  const { userId, amount, providerReference } = input;
  if (amount <= 0n) throw new Error("Amount must be positive");

  try {
    return await prisma.$transaction(async (tx) => {
      const salaryAccount = await tx.account.findFirst({ where: { userId, type: "SALARY" } });
      if (!salaryAccount) throw new Error("User has no salary account");

      // providerReference is @unique: a duplicate webhook fails right here.
      const payment = await tx.salaryPayment.create({ data: { userId, amount, providerReference } });

      const external = await getExternalAccountId(tx);
      await postTransaction(tx, {
        reference: `salary:${providerReference}`,
        type: "SALARY_RECEIPT",
        description: "Salary received",
        status: "SUCCESS",
        entries: [
          { accountId: external, amount: -amount },
          { accountId: salaryAccount.id, amount },
        ],
      });
      return { payment, duplicate: false };
    });
  } catch (e) {
    // P2002 = unique constraint violated = we already processed this payment.
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      const payment = await prisma.salaryPayment.findUniqueOrThrow({ where: { providerReference } });
      return { payment, duplicate: true };
    }
    throw e;
  }
}
