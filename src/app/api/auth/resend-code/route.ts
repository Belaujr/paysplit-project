import { z } from "zod";
import { prisma } from "@/lib/db";
import { resendVerification } from "@/lib/auth-service";

export const runtime = "nodejs";
const Body = z.object({ email: z.string().email() });

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Enter a valid email." }, { status: 400 });
  const { demoCode } = await resendVerification(prisma, parsed.data.email); // silently limited to 3 per 15 minutes
  return Response.json({ ok: true, message: "If a code can be sent, it is on its way.", ...(demoCode && { demoCode }) });
}
