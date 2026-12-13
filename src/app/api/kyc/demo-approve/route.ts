import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { ApiError, route } from "@/lib/api";
import { isDemo } from "@/lib/demo";
import { provisionSalaryAccount } from "@/lib/virtual-account";

export const runtime = "nodejs";

/** DEMO MODE ONLY: approves the signed-in user's identity check so testers can reach the financial features without real ID documents. */
export const POST = route(async (req) => {
  const u = await requireUser(req);
  if (!isDemo()) throw new ApiError("Not found.", 404);
  if (!u.emailVerified) throw new ApiError("Verify your email first.", 403);
  if (!u.country || !u.phone) throw new ApiError("Complete your profile basics first.", 422);
  await prisma.user.update({ where: { id: u.id }, data: { kycStatus: "APPROVED" } });
  try { await provisionSalaryAccount(prisma, u.id); } catch (e) { console.error("demo salary account failed", e); } // /api/kyc/status retries it
  return { ok: true };
});
