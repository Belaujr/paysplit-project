import { z } from "zod";
import { prisma } from "@/lib/db";
import { validatePassword } from "@/lib/auth-crypto";
import { registerUser } from "@/lib/auth-service";

export const runtime = "nodejs";

const Body = z.object({
  firstName: z.string().trim().min(1).max(60),
  lastName: z.string().trim().min(1).max(60),
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string(),
  confirmPassword: z.string(),
});

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Please fill in all fields with valid values." }, { status: 400 });
  const { password, confirmPassword, ...rest } = parsed.data;

  const problems = validatePassword(password);
  if (problems.length) return Response.json({ error: "Password is too weak.", requirements: problems }, { status: 400 });
  if (password !== confirmPassword) return Response.json({ error: "Passwords do not match." }, { status: 400 });

  const { demoCode } = await registerUser(prisma, { ...rest, password });
  // Same answer whether or not the email already existed.
  return Response.json({ ok: true, message: "If this email can be registered, a verification code has been sent.", ...(demoCode && { demoCode }) });
}
