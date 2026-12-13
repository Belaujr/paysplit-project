import { z } from "zod";
import { resolveAccount } from "@/lib/beneficiary-service";
import { requireUser } from "@/lib/session";

export const runtime = "nodejs";
const Body = z.object({ bankCode: z.string().min(2).max(10), accountNumber: z.string().regex(/^\d{10}$/) });

/** Account-name lookup shown to the user for confirmation before saving (FR-12). */
export async function POST(req: Request) {
  try { await requireUser(req); } catch (r) { return r as Response; }
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Enter a bank and a 10-digit account number." }, { status: 400 });
  const accountName = await resolveAccount(parsed.data.accountNumber, parsed.data.bankCode);
  if (!accountName) return Response.json({ error: "We couldn't verify this account." }, { status: 422 });
  return Response.json({ accountName });
}
