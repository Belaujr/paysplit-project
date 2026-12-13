import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { ApiError, parseBody, route, toKobo } from "@/lib/api";
import { moveToSalary } from "@/lib/wallet-service";

export const runtime = "nodejs";
const Body = z.object({ amount: z.union([z.string(), z.number()]) }); // naira

/** Send a header  Idempotency-Key: <unique string per user action>  (e.g. a UUID made when the confirm screen opens).
 *  If the user double-taps or the network retries, the same key can never move money twice. */
export const POST = route<{ id: string }>(async (req, { params }) => {
  const user = await requireUser(req);
  const key = req.headers.get("idempotency-key") ?? "";
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(key)) throw new ApiError("A valid Idempotency-Key header is required.", 400);
  const { amount } = await parseBody(req, Body);
  return moveToSalary(prisma, { userId: user.id, walletId: (await params).id, amount: toKobo(amount), idempotencyKey: key });
});
