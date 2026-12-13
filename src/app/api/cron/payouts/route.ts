import { prisma } from "@/lib/db";
import { processPayouts } from "@/lib/payout-service";

export const runtime = "nodejs";
export const maxDuration = 60;

/** Safety net: sends queued payouts and reconciles stuck ones. Call every 1-5 minutes from a scheduler
 *  (e.g. Vercel Cron) with the header  Authorization: Bearer <CRON_SECRET>. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return new Response("Forbidden", { status: 403 });
  return Response.json(await processPayouts(prisma));
}
