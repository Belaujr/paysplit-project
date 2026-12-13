import { z } from "zod";
import { prisma } from "@/lib/db";
import { verifyEmailCode } from "@/lib/auth-service";

export const runtime = "nodejs";
const Body = z.object({ email: z.string().email(), code: z.string().regex(/^\d{6}$/) });

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Enter the 6-digit code." }, { status: 400 });
  const ok = await verifyEmailCode(prisma, parsed.data.email, parsed.data.code);
  if (!ok) return Response.json({ error: "Invalid or expired code." }, { status: 400 });
  return Response.json({ ok: true });
}
