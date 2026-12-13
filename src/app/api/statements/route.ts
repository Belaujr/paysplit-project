import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { ApiError, route } from "@/lib/api";
import { buildPdf, ngn } from "@/lib/pdf";
import { statement, statementCsv } from "@/lib/transaction-service";

export const runtime = "nodejs";
export const maxDuration = 60;
const iso = (v: string | null) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);

/** GET /api/statements?format=csv|pdf&from=YYYY-MM-DD&to=YYYY-MM-DD  (period defaults to this month, max 366 days) */
export const GET = route(async (req) => {
  const user = await requireUser(req);
  const u = new URL(req.url).searchParams;
  const now = new Date().toISOString().slice(0, 10);
  const fromS = iso(u.get("from")) ?? now.slice(0, 8) + "01", toS = iso(u.get("to")) ?? now;
  const from = new Date(`${fromS}T00:00:00Z`), to = new Date(`${toS}T23:59:59.999Z`);
  if (to < from) throw new ApiError("The end date must be after the start date.", 400);
  if (to.getTime() - from.getTime() > 366 * 86_400_000) throw new ApiError("Choose a period of one year or less.", 400);

  const s = await statement(prisma, user.id, from, to);
  const name = `paysplit-statement-${fromS}-to-${toS}`;
  if (u.get("format") === "pdf") {
    const pdf = await buildPdf({
      title: "Account Statement", subtitle: `${fromS} to ${toS}`,
      summary: [["Opening balance", ngn(s.opening)], ["Total credits", ngn(s.credits)], ["Total debits", ngn(s.debits)], ["Closing balance", ngn(s.closing)]],
      table: { head: ["Date", "Reference", "Description", "Status", "Amount"], widths: [70, 110, 190, 60, 90], rows: s.lines.map((r) => [r.date.toISOString().slice(0, 10), r.reference, r.destination, r.status, ngn(BigInt(r.amount.kobo))]) },
      footer: s.truncated ? "Showing the first 5,000 entries. Choose a shorter period." : "Totals count successful entries only. Pending and failed entries are listed but not counted.",
    });
    return new Response(Buffer.from(pdf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${name}.pdf"` } });
  }
  return new Response(statementCsv(s), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${name}.csv"` } });
});
