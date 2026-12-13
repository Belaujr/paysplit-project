import { prisma } from "@/lib/db";
import { verifyDojahSignature } from "@/lib/dojah";
import { handleDojahKycResult } from "@/lib/kyc-service";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const rawBody = await req.text(); // exact bytes: the signature is over these
  const signature = req.headers.get("x-dojah-signature");
  // Per-subscription webhook secret from Dojah > Developers > Webhooks (NOT your API secret key).
  if (!verifyDojahSignature(rawBody, signature, process.env.DOJAH_WEBHOOK_SECRET ?? "")) {
    return new Response("Invalid signature", { status: 401 });
  }

  let result: unknown;
  try { result = JSON.parse(rawBody); } catch { return new Response("Bad JSON", { status: 400 }); }

  try {
    const outcome = await handleDojahKycResult(prisma, result);
    return Response.json({ ok: true, outcome });
  } catch (e) {
    console.error("Dojah webhook failed", e);
    return new Response("Processing failed", { status: 500 });
  }
}
