import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { route } from "@/lib/api";
import { getDashboard } from "@/lib/dashboard-service";

export const runtime = "nodejs";

export const GET = route(async (req) => getDashboard(prisma, (await requireUser(req)).id));
