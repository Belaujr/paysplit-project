import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { parseBody, route } from "@/lib/api";
import { nextExpectedSalaryDate } from "@/lib/salary-date";

export const runtime = "nodejs";

const view = (day: number | null) => ({
  expectedSalaryDay: day,
  // An ESTIMATE. It never triggers a split; only a confirmed salary payment does (FR-08).
  nextExpectedSalaryDate: day ? nextExpectedSalaryDate(day) : null,
});

export const GET = route(async (req) => view((await requireUser(req)).expectedSalaryDay));

export const PUT = route(async (req) => {
  const user = await requireUser(req);
  const { day } = await parseBody(req, z.object({ day: z.number().int().min(1).max(31) }));
  await prisma.user.update({ where: { id: user.id }, data: { expectedSalaryDay: day } });
  return view(day);
});
