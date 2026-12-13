import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { BeneficiaryError, createBeneficiary } from "@/lib/beneficiary-service";
import { maskAccountNumber } from "@/lib/payout-rules";

export const runtime = "nodejs";

const CATEGORIES = ["Family", "Personal", "Rent", "Utilities", "Education", "Bills", "Other"] as const;
const Body = z.object({
  name: z.string().trim().min(1).max(80),
  category: z.enum(CATEGORIES),
  bankCode: z.string().min(2).max(10),
  accountNumber: z.string().regex(/^\d{10}$/),
  narration: z.string().trim().max(100).optional(),
});

const view = (b: { id: string; name: string; category: string; bankName: string; accountNumber: string; accountName: string | null; narration: string | null; createdAt: Date }) => ({
  id: b.id, name: b.name, category: b.category, bankName: b.bankName,
  accountNumber: maskAccountNumber(b.accountNumber), accountName: b.accountName, narration: b.narration, createdAt: b.createdAt,
});

export async function GET(req: Request) {
  let user;
  try { user = await requireUser(req); } catch (r) { return r as Response; }
  const list = await prisma.beneficiary.findMany({ where: { userId: user.id, archivedAt: null }, orderBy: { createdAt: "desc" } });
  return Response.json({ beneficiaries: list.map(view) });
}

export async function POST(req: Request) {
  let user;
  try { user = await requireUser(req); } catch (r) { return r as Response; }
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Please check the details and try again." }, { status: 400 });
  try {
    const b = await createBeneficiary(prisma, { userId: user.id, ...parsed.data });
    return Response.json({ beneficiary: view(b) }, { status: 201 });
  } catch (e) {
    if (e instanceof BeneficiaryError) return Response.json({ error: e.message }, { status: e.status });
    throw e;
  }
}
