import { prisma } from "@/lib/db";
import { sendMonthlySummaries } from "@/lib/notification-service";

export const runtime = "nodejs";
export const maxDuration = 60;

/** Call once a month (e.g. the 1st) with  Authorization: Bearer <CRON_SECRET>. Summarises the previous month unless ?year=&month= is given.
 *  Safe to call twice: nobody gets the same summary again. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return new Response("Forbidden", { status: 403 });
  const u = new URL(req.url).searchParams, now = new Date();
  const prev = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
  const year = Number(u.get("year")) || prev.getUTCFullYear(), month = Number(u.get("month")) || prev.getUTCMonth() + 1;
  if (month < 1 || month > 12) return new Response("Bad month", { status: 400 });
  return Response.json(await sendMonthlySummaries(prisma, year, month));
}
