import { listBanks } from "@/lib/beneficiary-service";
import { requireUser } from "@/lib/session";

export const runtime = "nodejs";

export async function GET(req: Request) {
  try { await requireUser(req); } catch (r) { return r as Response; }
  try {
    return Response.json({ banks: await listBanks() });
  } catch {
    return Response.json({ error: "Bank list is temporarily unavailable." }, { status: 503 });
  }
}
