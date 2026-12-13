import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/admin-auth";
import { route } from "@/lib/api";
import { listPayIns } from "@/lib/admin-service";

export const runtime = "nodejs";
export const GET = route(async (req) => { await requireAdmin(req); return { runs: await listPayIns(prisma) }; });
