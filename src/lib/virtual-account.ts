import { PrismaClient } from "@prisma/client";
import { isDemo } from "./demo";
import { PaystackError, paystackRequest } from "./paystack-client";

/**
 * Gives an approved user their dedicated salary account (FR-07).
 * Safe to call twice: returns the existing account if there is one.
 * Flow (Nigeria): 1) create Paystack customer  2) create dedicated account for that customer.
 */
export async function provisionSalaryAccount(prisma: PrismaClient, userId: string) {
  return prisma.$transaction(
    async (tx) => {
      // One provisioning per user at a time (otherwise two clicks could create two bank accounts).
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${userId}))`;

      const user = await tx.user.findUniqueOrThrow({ where: { id: userId } });
      if (user.kycStatus !== "APPROVED") throw new Error("KYC approval is required first");

      const existing = await tx.account.findFirst({ where: { userId, type: "SALARY" } });
      if (existing?.accountNumber) return existing;
      if (!user.phone) throw new Error("A phone number is required to create a salary account");

      let customerCode = user.paystackCustomerCode;
      if (!customerCode) {
        try {
          const res = await paystackRequest("POST", "/customer", {
            email: user.email, first_name: user.firstName, last_name: user.lastName, phone: user.phone,
          });
          customerCode = res.data?.customer_code;
          if (!customerCode) throw new Error(`Unexpected Paystack customer response: ${JSON.stringify(res)}`);
          // Save immediately on a separate connection, so a later failure doesn't lose it.
          await prisma.user.update({ where: { id: userId }, data: { paystackCustomerCode: customerCode } });
        } catch (e) { if (!isDemo()) throw e; } // demo mode carries on with a pretend account
      }

      // In test mode Paystack only accepts "test-bank". For live, set PAYSTACK_DVA_BANK (e.g. "wema-bank").
      const isTest = (process.env.PAYSTACK_SECRET_KEY ?? "").startsWith("sk_test_");
      const preferred_bank = process.env.PAYSTACK_DVA_BANK ?? (isTest ? "test-bank" : "wema-bank");

      let dva: any;
      try {
        if (!customerCode) throw new PaystackError("No Paystack customer (demo mode)", 0, { code: "feature_unavailable" });
        dva = await paystackRequest("POST", "/dedicated_account", { customer: customerCode, preferred_bank });
      } catch (e) {
        // LOCAL TESTING ONLY: Paystack hasn't enabled Dedicated NUBAN for this business yet. With DEV_FAKE_SALARY_ACCOUNT=true
        // (and a TEST key, outside production) we make a pretend account number so the rest of the app can be tried.
        // It can't receive real money. Real salary needs the real Paystack feature.
        const unavailable = e instanceof PaystackError && (e.body as { code?: string } | null)?.code === "feature_unavailable";
        const allowed = isDemo() || (process.env.DEV_FAKE_SALARY_ACCOUNT === "true" && process.env.NODE_ENV !== "production");
        if (!(unavailable && isTest && allowed)) throw e;
        const fake = "99" + Math.floor(Math.random() * 1e8).toString().padStart(8, "0");
        dva = { data: { account_number: fake, account_name: `${user.firstName} ${user.lastName}`, bank: { name: "Test Bank (local only)" } } };
      }
      const d = dva.data;
      if (!d?.account_number) {
        // Paste this message back to me if you see it: it shows the real response shape.
        throw new Error(`Unexpected Paystack dedicated account response: ${JSON.stringify(dva)}`);
      }

      const details = {
        accountNumber: String(d.account_number),
        bankName: d.bank?.name ?? null,
        accountName: d.account_name ?? null,
      };
      return existing
        ? tx.account.update({ where: { id: existing.id }, data: details })
        : tx.account.create({ data: { userId, type: "SALARY", ...details } });
    },
    { timeout: 45_000, maxWait: 10_000 } // the transaction waits on Paystack, so allow extra time
  );
}
