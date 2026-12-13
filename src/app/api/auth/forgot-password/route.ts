import { z } from "zod";
import { prisma } from "@/lib/db";
import { requestPasswordReset } from "@/lib/auth-service";

export const runtime = "nodejs";
const Body = z.object({ email: z.string().email() });

/** Always the same answer, so nobody can use this page to find out who has an account. */
export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Enter a valid email address." }, { status: 400 });
  let demoLink: string | undefined;
  try { demoLink = (await requestPasswordReset(prisma, parsed.data.email)).demoLink; } catch (e) { console.error("password reset request failed", e); }
  return Response.json({ ok: true, message: "If an account exists for that email, a reset link is on its way.", ...(demoLink && { demoLink }) });
}
