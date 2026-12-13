import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { ApiError, route } from "@/lib/api";
import { buildPdf, ngn } from "@/lib/pdf";
import { getTransaction } from "@/lib/transaction-service";

export const runtime = "nodejs";

/** A receipt for a successful transaction, built from the authoritative ledger record (FR-23). */
export const GET = route<{ id: string }>(async (req, { params }) => {
  const user = await requireUser(req);
  const t = await getTransaction(prisma, user.id, (await params).id);
  if (!t.receiptAvailable) throw new ApiError("A receipt is only available for successful transactions.", 409);
  const pdf = await buildPdf({
    title: "Transaction Receipt", subtitle: `Issued ${new Date().toISOString().slice(0, 10)}`,
    summary: [["Reference", t.reference], ["Amount", ngn(BigInt(t.amount.kobo))], ["Status", "Successful"], ["Date", new Date(t.date).toISOString().replace("T", " ").slice(0, 16) + " UTC"],
      ["Type", t.category], ["From", t.source], ["To", t.destinationDetail], ...(t.providerReference ? [["Provider reference", t.providerReference] as [string, string]] : [])],
    footer: "This receipt reflects the PaySplit ledger record for this transaction.",
  });
  return new Response(Buffer.from(pdf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${t.reference}.pdf"` } });
});
