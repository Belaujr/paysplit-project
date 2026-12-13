import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { parseBody, route } from "@/lib/api";
import { archiveBeneficiary, getBeneficiaryDetail, updateBeneficiary } from "@/lib/beneficiary-service";

export const runtime = "nodejs";

const Patch = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  category: z.enum(["Family", "Personal", "Rent", "Utilities", "Education", "Bills", "Other"]).optional(),
  narration: z.string().trim().max(100).nullable().optional(),
  bankCode: z.string().min(2).max(10).optional(),
  accountNumber: z.string().regex(/^\d{10}$/).optional(),
});

export const GET = route<{ id: string }>(async (req, { params }) => {
  const user = await requireUser(req);
  const reveal = new URL(req.url).searchParams.get("reveal") === "1"; // masked by default
  return { beneficiary: await getBeneficiaryDetail(prisma, user.id, (await params).id, reveal) };
});

export const PATCH = route<{ id: string }>(async (req, { params }) => {
  const user = await requireUser(req);
  return { beneficiary: await updateBeneficiary(prisma, user.id, (await params).id, await parseBody(req, Patch)) };
});

export const DELETE = route<{ id: string }>(async (req, { params }) => {
  const user = await requireUser(req);
  return archiveBeneficiary(prisma, user.id, (await params).id);
});
