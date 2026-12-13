import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/admin-auth";
import { route } from "@/lib/api";
import { getUserDetail } from "@/lib/admin-service";

export const runtime = "nodejs";
export const GET = route<{ id: string }>(async (req, { params }) => { await requireAdmin(req); return getUserDetail(prisma, (await params).id); });
