import { z } from "zod";
import { prisma } from "@/lib/db";
import { loginUser } from "@/lib/auth-service";
import { sessionCookieHeader } from "@/lib/session";

export const runtime = "nodejs";
const Body = z.object({ email: z.string().email(), password: z.string().min(1), remember: z.boolean().optional() });

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Enter your email and password." }, { status: 400 });

  const r = await loginUser(prisma, parsed.data.email, parsed.data.password, parsed.data.remember ?? false);
  if (!r.ok) {
    const map = {
      INVALID: { status: 401, error: "Incorrect email or password." },
      LOCKED: { status: 429, error: "Too many attempts. Try again in 15 minutes." },
      EMAIL_NOT_VERIFIED: { status: 403, error: "Please verify your email first.", code: "EMAIL_NOT_VERIFIED" },
    }[r.reason];
    return Response.json({ error: map.error, code: (map as any).code }, { status: map.status });
  }
  return Response.json({ ok: true, user: r.user }, { headers: { "Set-Cookie": sessionCookieHeader(r.token, r.maxAge) } });
}
