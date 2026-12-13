import { prisma } from "@/lib/db";
import { logout } from "@/lib/auth-service";
import { SESSION_COOKIE, clearCookieHeader, readCookie } from "@/lib/session";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const token = readCookie(req, SESSION_COOKIE);
  if (token) await logout(prisma, token);
  return Response.json({ ok: true }, { headers: { "Set-Cookie": clearCookieHeader() } });
}
