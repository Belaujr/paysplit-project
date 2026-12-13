const BASE = "https://api.paystack.co";

export class PaystackError extends Error {
  constructor(message: string, public status: number, public body: unknown) {
    super(message);
  }
}

/** Small wrapper around fetch for Paystack. The secret key is read here, on the server only. */
export async function paystackRequest<T = any>(method: "GET" | "POST", path: string, body?: object): Promise<T> {
  const key = process.env.PAYSTACK_SECRET_KEY;
  if (!key) throw new Error("PAYSTACK_SECRET_KEY is not set");

  const res = await fetch(BASE + path, {
    method,
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15_000),
  });
  const json: any = await res.json().catch(() => null);
  if (!res.ok || !json?.status) {
    throw new PaystackError(json?.message ?? `Paystack error ${res.status}`, res.status, json);
  }
  return json as T;
}
