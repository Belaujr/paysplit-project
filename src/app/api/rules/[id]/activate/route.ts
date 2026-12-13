import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { parseBody, route } from "@/lib/api";
import { activateRule } from "@/lib/rule-service";

export const runtime = "nodejs";
const Body = z.object({ confirm: z.literal(true) }); // the user must explicitly confirm after reviewing (FR-16)

export const POST = route<{ id: string }>(async (req, { params }) => {
  const user = await requireUser(req);
  await parseBody(req, Body);
  return { rule: await activateRule(prisma, user.id, (await params).id) };
});
