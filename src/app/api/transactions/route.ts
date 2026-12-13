import { LedgerStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { route } from "@/lib/api";
import { listTransactions } from "@/lib/transaction-service";

export const runtime = "nodejs";
const STATUSES = ["PENDING", "SUCCESS", "FAILED", "REVERSED"];
const day = (v: string | null, end = false) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(`${v}T${end ? "23:59:59.999" : "00:00:00"}Z`) : undefined);

export const GET = route(async (req) => {
  const user = await requireUser(req);
  const u = new URL(req.url).searchParams;
  const kind = u.get("type"), status = u.get("status")?.toUpperCase();
  return listTransactions(prisma, user.id, {
    kind: kind === "salary" || kind === "wallet" || kind === "beneficiary" ? kind : undefined,
    status: status && STATUSES.includes(status) ? (status as LedgerStatus) : undefined,
    q: u.get("q")?.slice(0, 80) || undefined, from: day(u.get("from")), to: day(u.get("to"), true),
    page: Number(u.get("page")) || 1, pageSize: 10,
  });
});
