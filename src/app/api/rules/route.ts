import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { parseBody, route, toBps, toKobo } from "@/lib/api";
import { createRule, listRules } from "@/lib/rule-service";
import { nextExpectedSalaryDate } from "@/lib/salary-date";

export const runtime = "nodejs";

const Body = z.object({
  name: z.string().trim().min(1).max(60),
  destinationType: z.enum(["WALLET", "BENEFICIARY"]),
  destinationId: z.string().min(1),
  method: z.enum(["FIXED", "PERCENTAGE"]),
  value: z.union([z.string(), z.number()]), // naira for FIXED, percent for PERCENTAGE
  priority: z.number().int().min(1).max(10),
});

export const GET = route(async (req) => {
  const user = await requireUser(req);
  const status = new URL(req.url).searchParams.get("status")?.toUpperCase();
  const valid = status === "ACTIVE" || status === "PAUSED" || status === "DRAFT" ? status : undefined;
  return {
    rules: await listRules(prisma, user.id, valid),
    nextExpectedSalaryDate: user.expectedSalaryDay ? nextExpectedSalaryDate(user.expectedSalaryDay) : null, // an estimate, not a confirmation
  };
});

export const POST = route(async (req) => {
  const user = await requireUser(req);
  const b = await parseBody(req, Body);
  const value = b.method === "FIXED" ? toKobo(b.value) : toBps(b.value);
  const rule = await createRule(prisma, user.id, { ...b, value });
  return Response.json({ rule }, { status: 201 });
});
