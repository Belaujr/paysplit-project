import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/admin-auth";
import { route } from "@/lib/api";
import { listUsers } from "@/lib/admin-service";

export const runtime = "nodejs";
export const GET = route(async (req) => {
  await requireAdmin(req);
  const u = new URL(req.url).searchParams, f = u.get("filter");
  return listUsers(prisma, { q: u.get("q")?.slice(0, 80) || undefined, filter: f === "verified" || f === "unverified" ? f : undefined, page: Number(u.get("page")) || 1 });
});
