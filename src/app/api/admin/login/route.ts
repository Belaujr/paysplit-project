import { z } from "zod";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { loginUser, logout } from "@/lib/auth-service";
import { sessionCookieHeader } from "@/lib/session";

export const runtime = "nodejs";
const Body = z.object({ email: z.string().email(), password: z.string().min(1), remember: z.boolean().optional() });

/** Admin sign-in. A customer account gets the same "incorrect email or password" answer, so this door reveals nothing. */
export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Enter your email and password." }, { status: 400 });
  const r = await loginUser(prisma, parsed.data.email, parsed.data.password, parsed.data.remember ?? false);
  if (!r.ok) {
    if (r.reason === "LOCKED") return Response.json({ error: "Too many attempts. Try again in 15 minutes." }, { status: 429 });
    return Response.json({ error: "Incorrect email or password." }, { status: 401 });
  }
  if (!r.user.isAdmin) {
    await logout(prisma, r.token); // end the session we just made
    await audit(prisma, r.user.id, "ADMIN_LOGIN_DENIED");
    return Response.json({ error: "Incorrect email or password." }, { status: 401 });
  }
  await audit(prisma, r.user.id, "ADMIN_LOGIN");
  return Response.json({ ok: true, user: r.user }, { headers: { "Set-Cookie": sessionCookieHeader(r.token, r.maxAge) } });
}
