import type { User } from "@prisma/client";
import { prisma } from "./db";
import { getUserByToken, SESSION_TTL_SECONDS } from "./auth-service";

export const SESSION_COOKIE = "ps_session";

export function readCookie(req: Request, name: string): string | null {
  const header = req.headers.get("cookie") ?? "";
  for (const part of header.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return decodeURIComponent(v.join("="));
  }
  return null;
}

// HttpOnly: JavaScript in the page can't read it. SameSite=Lax: other sites can't make your browser POST with it.
export function sessionCookieHeader(token: string, maxAgeSeconds: number = SESSION_TTL_SECONDS): string {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${SESSION_COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAgeSeconds}${secure}`;
}
export const clearCookieHeader = () => `${SESSION_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`;

export async function getSessionUser(req: Request): Promise<User | null> {
  const token = readCookie(req, SESSION_COOKIE);
  return token ? getUserByToken(prisma, token) : null;
}

/** For route handlers: returns the logged-in user or throws a 401 Response (catch it and return it). */
export async function requireUser(req: Request): Promise<User> {
  const user = await getSessionUser(req);
  if (!user) throw new Response("Unauthorized", { status: 401 });
  return user;
}
export async function requireUserId(req: Request): Promise<string> {
  return (await requireUser(req)).id;
}
