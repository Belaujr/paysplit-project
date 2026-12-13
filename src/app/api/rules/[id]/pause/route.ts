import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { route } from "@/lib/api";
import { pauseRule } from "@/lib/rule-service";

export const runtime = "nodejs";

export const POST = route<{ id: string }>(async (req, { params }) => {
  const user = await requireUser(req);
  return { rule: await pauseRule(prisma, user.id, (await params).id) };
});
