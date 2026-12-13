import crypto from "crypto";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/session";

export const runtime = "nodejs";

/** Starts a verification: creates the reference_id and returns what the Dojah widget needs.
 *  appId, publicKey and widgetId are public values (safe in the browser). Never return DOJAH_SECRET_KEY. */
export async function POST(req: Request) {
  let userId: string;
  try { userId = await requireUserId(req); } catch (r) { return r as Response; }

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) return Response.json({ error: "User not found" }, { status: 404 });
  if (!user.emailVerified) return Response.json({ error: "Verify your email first" }, { status: 403 });
  if (!user.country || !user.phone) return Response.json({ error: "Complete your profile basics first." }, { status: 422 });
  if (user.kycStatus === "APPROVED") return Response.json({ error: "Already verified" }, { status: 409 });
  if (user.kycStatus === "PENDING_REVIEW") return Response.json({ error: "Verification is already under review" }, { status: 409 });

  const referenceId = `kyc_${crypto.randomUUID()}`; // >10 chars, as Dojah recommends
  await prisma.kycSession.create({ data: { id: referenceId, userId } });
  if (user.kycStatus === "NOT_STARTED") {
    await prisma.user.update({ where: { id: userId }, data: { kycStatus: "IN_PROGRESS" } });
  }

  return Response.json({
    referenceId,
    appId: process.env.DOJAH_APP_ID,
    publicKey: process.env.DOJAH_PUBLIC_KEY,
    widgetId: process.env.DOJAH_WIDGET_ID,
    userData: { first_name: user.firstName, last_name: user.lastName },
  });
}
