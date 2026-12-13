import crypto from "crypto";

/** Paystack signs the RAW request body with HMAC-SHA512 using your secret key. */
export function signPayload(rawBody: string, secret: string): string {
  return crypto.createHmac("sha512", secret).update(rawBody).digest("hex");
}

export function verifySignature(rawBody: string, signature: string | null, secret: string): boolean {
  if (!signature || !secret) return false;
  const expected = Buffer.from(signPayload(rawBody, secret));
  const given = Buffer.from(signature.toLowerCase());
  // timingSafeEqual throws if lengths differ, so check first. It also avoids timing attacks.
  return expected.length === given.length && crypto.timingSafeEqual(expected, given);
}

export interface ParsedCharge {
  reference: string;
  amountKobo: bigint;
  customerCode: string | null;
  receiverAccountNumber: string | null;
  channel: string | null;
}

/** Pulls out only the fields we need and rejects anything malformed. */
export function parseChargeSuccess(event: any): ParsedCharge {
  const d = event?.data;
  if (!d || typeof d.reference !== "string" || d.reference.length === 0) throw new Error("Missing reference");
  if (!Number.isInteger(d.amount) || d.amount <= 0) throw new Error("Invalid amount");
  return {
    reference: d.reference,
    amountKobo: BigInt(d.amount),
    customerCode: d.customer?.customer_code ?? null,
    receiverAccountNumber: d.authorization?.receiver_bank_account_number ?? null,
    channel: d.authorization?.channel ?? d.channel ?? null,
  };
}

/** A fake charge.success shaped like a Paystack dedicated-account credit. Used by the admin test pay-in. */
export function buildTestChargeSuccess(i: {
  reference: string; amountKobo: bigint; customerCode: string | null; accountNumber: string | null;
}) {
  return {
    event: "charge.success",
    data: {
      reference: i.reference,
      amount: Number(i.amountKobo),
      currency: "NGN",
      status: "success",
      channel: "dedicated_nuban",
      customer: { customer_code: i.customerCode },
      authorization: { channel: "dedicated_nuban", receiver_bank_account_number: i.accountNumber },
    },
  };
}
