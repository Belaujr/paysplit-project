import { z } from "zod";
import { prisma } from "@/lib/db";
import { validatePassword } from "@/lib/auth-crypto";
import { resetPassword } from "@/lib/auth-service";

export const runtime = "nodejs";
const Body = z.object({ token: z.string().min(20).max(200), newPassword: z.string(), confirmPassword: z.string() });

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "This reset link isn't valid." }, { status: 400 });
  const { token, newPassword, confirmPassword } = parsed.data;
  const problems = validatePassword(newPassword);
  if (problems.length) return Response.json({ error: "The new password is too weak.", requirements: problems }, { status: 400 });
  if (newPassword !== confirmPassword) return Response.json({ error: "The passwords do not match." }, { status: 400 });
  const r = await resetPassword(prisma, token, newPassword);
  if (!r.ok) return Response.json({ error: "This reset link has expired or was already used. Request a new one." }, { status: 400 });
  return Response.json({ ok: true, isAdmin: r.isAdmin });
}
