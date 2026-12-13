import { prisma } from "@/lib/db";
import { verifySignature } from "@/lib/paystack";
import { handlePaystackEvent } from "@/lib/webhook-service";

export const runtime = "nodejs"; // Prisma and crypto need the Node runtime

export async function POST(req: Request) {
  // IMPORTANT: read the raw text. The signature is over the exact bytes Paystack sent,
  // so never JSON.parse and re-stringify before verifying.
  const rawBody = await req.text();
  const signature = req.headers.get("x-paystack-signature");

  if (!verifySignature(rawBody, signature, process.env.PAYSTACK_SECRET_KEY ?? "")) {
    return new Response("Invalid signature", { status: 401 });
  }

  let event: unknown;
  try {
    event = JSON.parse(rawBody);
  } catch {
    return new Response("Bad JSON", { status: 400 });
  }

  try {
    const outcome = await handlePaystackEvent(prisma, event);
    return Response.json({ ok: true, outcome });
  } catch (e) {
    console.error("Paystack webhook failed", e);
    return new Response("Processing failed", { status: 500 }); // non-200 makes Paystack retry
  }
}
