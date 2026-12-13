import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { ApiError, parseBody, route, toBps, toKobo } from "@/lib/api";
import { deleteRule, getRule, updateRule } from "@/lib/rule-service";

export const runtime = "nodejs";

const Patch = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  method: z.enum(["FIXED", "PERCENTAGE"]).optional(),
  value: z.union([z.string(), z.number()]).optional(),
  priority: z.number().int().min(1).max(10).optional(),
});

export const GET = route<{ id: string }>(async (req, { params }) => {
  const user = await requireUser(req);
  return { rule: await getRule(prisma, user.id, (await params).id) };
});

export const PATCH = route<{ id: string }>(async (req, { params }) => {
  const user = await requireUser(req);
  const b = await parseBody(req, Patch);
  const id = (await params).id;
  let value: bigint | undefined;
  if (b.value !== undefined) {
    // The method decides how to read the value; if it isn't being changed, look up the current one.
    const method = b.method ?? (await prisma.splitRule.findFirst({ where: { id, userId: user.id } }))?.method;
    if (!method) throw new ApiError("Rule not found.", 404);
    value = method === "FIXED" ? toKobo(b.value) : toBps(b.value);
  }
  return { rule: await updateRule(prisma, user.id, id, { name: b.name, method: b.method, value, priority: b.priority }) };
});

export const DELETE = route<{ id: string }>(async (req, { params }) => {
  const user = await requireUser(req);
  return deleteRule(prisma, user.id, (await params).id);
});
