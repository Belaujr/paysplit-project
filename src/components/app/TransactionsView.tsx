"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ErrorText, Field, Modal, api, inputCls, outlineBtn, primaryBtn } from "../ui";
import { naira } from "./AppShell";

interface Row { id: string; reference: string; type: string; destination: string; category: string; date: string; status: string; amount: { kobo: string; naira: string } }
interface Detail extends Row { source: string; destinationDetail: string; rule: string | null; providerReference: string | null; failureReason: string | null; uncertain: boolean; receiptAvailable: boolean }
const STATUS: Record<string, [string, string]> = { SUCCESS: ["Success", "bg-green-50 text-green-700"], PENDING: ["Pending", "bg-amber-50 text-amber-700"], FAILED: ["Failed", "bg-red-50 text-red-600"], REVERSED: ["Reversed", "bg-[#F2F4F7] text-[#667085]"] };
const panel = "rounded-[20px] border border-[#E9EDF2] bg-white p-5";
const when = (d: string) => new Date(d).toLocaleString("en-NG", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
const signed = (a: Row["amount"]) => `${BigInt(a.kobo) >= 0n ? "+" : "-"}${naira(a.naira.replace("-", ""))}`;
const amountColor = (r: Row) => (BigInt(r.amount.kobo) >= 0n ? "text-green-600" : r.type === "BENEFICIARY_TRANSFER" ? "text-red-600" : "text-[#33A6F6]");

/** Fetches a file with the login cookie and saves it, so errors show as a message instead of a blank page. */
async function download(url: string): Promise<string | null> {
  const res = await fetch(url);
  if (!res.ok) return (await res.json().catch(() => ({}))).error ?? "The download failed. Please try again.";
  const name = /filename="([^"]+)"/.exec(res.headers.get("content-disposition") ?? "")?.[1] ?? "paysplit-file";
  const a = document.createElement("a"); a.href = URL.createObjectURL(await res.blob()); a.download = name; a.click(); URL.revokeObjectURL(a.href);
  return null;
}

export default function TransactionsView() {
  const [q, setQ] = useState(""); const [dq, setDq] = useState("");
  const [kind, setKind] = useState(""); const [status, setStatus] = useState(""); const [from, setFrom] = useState(""); const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ rows: Row[]; total: number; pageSize: number } | null>(null);
  const [openId, setOpenId] = useState<string | null>(null); const [exporting, setExporting] = useState(false);

  useEffect(() => { const t = setTimeout(() => { setDq(q); setPage(1); }, 300); return () => clearTimeout(t); }, [q]); // wait for the user to stop typing
  const load = useCallback(async () => {
    const p = new URLSearchParams({ page: String(page) });
    if (dq) p.set("q", dq); if (kind) p.set("type", kind); if (status) p.set("status", status); if (from) p.set("from", from); if (to) p.set("to", to);
    const r = await api(`/api/transactions?${p}`);
    if (r.ok) setData(r.data);
  }, [page, dq, kind, status, from, to]);
  useEffect(() => { load(); }, [load]);

  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const pick = (setter: (v: string) => void) => (v: string) => { setter(v); setPage(1); };

  return (
    <main className="mx-auto max-w-[1240px] px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h1 className="text-[24px] font-medium">Transactions</h1><p className="mt-1 text-[12px] text-[#667085]"><Link href="/dashboard" className="text-[#33A6F6]">Dashboard</Link> / Transactions</p></div>
        <button onClick={() => setExporting(true)} className={`${primaryBtn} !h-11 !text-[13px]`}>⇪ Export Statement</button>
      </div>

      <div className={`${panel} mt-5`}>
        <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-[14px]">Transaction &amp; Splits History</p>
          <div className="flex flex-wrap items-center gap-2">
            <input aria-label="Search transactions" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" className="h-9 w-40 rounded-lg border border-[#E4E7EC] px-3 text-[13px] outline-none focus:border-[#33A6F6]" />
            <div className="rounded-lg bg-[#F2F4F7] p-1 text-[12px]">{([["", "All"], ["salary", "Salary"], ["wallet", "Wallet"], ["beneficiary", "Beneficiary"]] as const).map(([k, l]) => <button key={k} onClick={() => pick(setKind)(k)} className={`rounded-md px-3 py-1 ${kind === k ? "bg-white font-medium shadow-sm" : "text-[#667085]"}`}>{l}</button>)}</div>
          </div></div>
        <div className="mt-3 flex flex-wrap items-center gap-3 text-[12px] text-[#667085]">
          <label>Status <select value={status} onChange={(e) => pick(setStatus)(e.target.value)} className="ml-1 h-8 rounded-lg border border-[#E4E7EC] bg-white px-2 text-[#101828]"><option value="">All</option><option value="SUCCESS">Success</option><option value="PENDING">Pending</option><option value="FAILED">Failed</option><option value="REVERSED">Reversed</option></select></label>
          <label>From <input type="date" value={from} onChange={(e) => pick(setFrom)(e.target.value)} className="ml-1 h-8 rounded-lg border border-[#E4E7EC] px-2 text-[#101828]" /></label>
          <label>To <input type="date" value={to} onChange={(e) => pick(setTo)(e.target.value)} className="ml-1 h-8 rounded-lg border border-[#E4E7EC] px-2 text-[#101828]" /></label>
          {(q || kind || status || from || to) && <button onClick={() => { setQ(""); setKind(""); setStatus(""); setFrom(""); setTo(""); setPage(1); }} className="text-[#33A6F6]">Clear filters</button>}
        </div>

        {data === null ? <p className="py-12 text-center text-sm text-[#667085]">Loading…</p> : data.rows.length === 0 ? (
          <div className="py-14 text-center"><p className="font-medium">No transactions available</p><p className="text-[13px] text-[#667085]">{q || kind || status || from || to ? "Nothing matches these filters." : "Your salary and splits will show up here."}</p></div>
        ) : (
          <div className="mt-3 overflow-x-auto"><table className="w-full min-w-[760px] text-left text-[13px]"><thead className="text-[12px] text-[#667085]"><tr><th className="py-2 font-normal">Reference</th><th className="font-normal">Destination</th><th className="font-normal">Category</th><th className="font-normal">Date</th><th className="font-normal">Status</th><th className="text-right font-normal">Amount</th><th /></tr></thead><tbody>
            {data.rows.map((r) => { const [label, cls] = STATUS[r.status] ?? [r.status, ""]; return (
              <tr key={r.id} onClick={() => setOpenId(r.id)} className="cursor-pointer border-t hover:bg-[#F9FAFB]"><td className="py-3 text-[12px]">{r.reference}</td><td>{r.destination}</td><td><span className="rounded bg-[#F2F4F7] px-2 py-0.5 text-[12px]">{r.category}</span></td><td>{when(r.date)}</td>
                <td><span className={`rounded-full px-2 py-0.5 text-[11px] ${cls}`}>{label}</span></td><td className={`text-right ${amountColor(r)}`}>{signed(r.amount)}</td><td className="pl-2 text-[#667085]">›</td></tr>); })}</tbody></table></div>)}

        {data && data.total > 0 && (<div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#667085]"><span>Showing {data.rows.length} of {data.total.toLocaleString()} entries</span>
          <span className="flex items-center gap-3"><button disabled={page <= 1} onClick={() => setPage(page - 1)} className="rounded-lg border px-3 py-1 disabled:opacity-40">‹ Previous</button>Page {page} of {pages}<button disabled={page >= pages} onClick={() => setPage(page + 1)} className="rounded-lg border px-3 py-1 disabled:opacity-40">Next ›</button></span></div>)}
      </div>

      {openId && <DetailPanel id={openId} onClose={() => setOpenId(null)} />}
      {exporting && <ExportModal onClose={() => setExporting(false)} />}
    </main>
  );
}

function DetailPanel({ id, onClose }: { id: string; onClose: () => void }) {
  const [t, setT] = useState<Detail | null>(null); const [error, setError] = useState<string | null>(null);
  useEffect(() => { api(`/api/transactions/${id}`).then((r) => (r.ok ? setT(r.data.transaction) : setError(r.data.error ?? "Could not load this transaction."))); }, [id]);
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === "Escape" && onClose(); window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [onClose]);

  const [label, cls] = t ? STATUS[t.status] ?? [t.status, ""] : ["", ""];
  const rowsList: [string, string | null][] = t ? [["Recipient / Destination", t.destinationDetail], ["Category", t.category], ["From", t.source], ["Timestamp", when(t.date)], ["Reference", t.reference], ["Provider reference", t.providerReference], ["Split rule", t.rule], ["Fees", "₦0"]] : [];
  return (
    <div className="fixed inset-0 z-50 bg-black/30 backdrop-blur-sm" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <aside role="dialog" aria-modal="true" aria-label="Transaction details" className="absolute right-0 top-0 h-full w-full max-w-[400px] overflow-y-auto bg-white p-6 shadow-2xl">
        <div className="flex items-center justify-between"><h2 className="text-[16px] font-medium">Transaction Details</h2><button onClick={onClose} aria-label="Close" className="text-[#667085]">✕</button></div>
        {error && <div className="mt-4"><ErrorText>{error}</ErrorText></div>}
        {!t && !error && <p className="py-10 text-center text-sm text-[#667085]">Loading…</p>}
        {t && (<>
          <div className="mt-5 rounded-2xl bg-[#F9FAFB] p-5 text-center"><p className="text-[12px] text-[#667085]">{BigInt(t.amount.kobo) >= 0n ? "Amount received" : "Amount sent"}</p><p className="mt-1 text-[30px] font-semibold">{naira(t.amount.naira.replace("-", ""))}</p><span className={`mt-1 inline-block rounded-full px-3 py-0.5 text-[11px] ${cls}`}>{label}</span></div>
          {t.uncertain && <p className="mt-3 rounded-lg bg-amber-50 p-3 text-[12px] text-amber-800">We&rsquo;re waiting for the bank to confirm this transfer. It isn&rsquo;t failed, and the money is held until we know.</p>}
          {t.failureReason && <p className="mt-3 rounded-lg bg-red-50 p-3 text-[12px] text-red-700">{t.failureReason} The amount was returned to your salary account.</p>}
          <dl className="mt-4 divide-y text-[13px]">{rowsList.filter(([, v]) => v).map(([k, v]) => <div key={k} className="flex justify-between gap-4 py-3"><dt className="text-[#667085]">{k}</dt><dd className="break-all text-right font-medium">{v}</dd></div>)}</dl>
          {t.receiptAvailable && <button onClick={async () => setError(await download(`/api/transactions/${t.id}/receipt`))} className={`${outlineBtn} mt-4 w-full`}>⇪ Download receipt (PDF)</button>}
        </>)}
      </aside>
    </div>
  );
}

function ExportModal({ onClose }: { onClose: () => void }) {
  const today = new Date().toISOString().slice(0, 10);
  const [from, setFrom] = useState(today.slice(0, 8) + "01"); const [to, setTo] = useState(today);
  const [busy, setBusy] = useState<"csv" | "pdf" | null>(null); const [error, setError] = useState<string | null>(null);
  async function go(format: "csv" | "pdf") { setBusy(format); setError(null); const e = await download(`/api/statements?format=${format}&from=${from}&to=${to}`); setBusy(null); if (e) setError(e); else onClose(); }
  return (
    <Modal title="Export Statement" onClose={onClose}><div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2"><Field label="From" htmlFor="x-from"><input id="x-from" type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} className={inputCls} /></Field><Field label="To" htmlFor="x-to"><input id="x-to" type="date" value={to} min={from} max={today} onChange={(e) => setTo(e.target.value)} className={inputCls} /></Field></div>
      <p className="text-[12px] text-[#667085]">Choose a period of up to one year. Totals count successful entries only; pending and failed ones are listed but not counted.</p>
      {error && <ErrorText>{error}</ErrorText>}
      <div className="grid gap-3 sm:grid-cols-2"><button disabled={!!busy} onClick={() => go("csv")} className={outlineBtn}>{busy === "csv" ? "Preparing…" : "Download CSV"}</button><button disabled={!!busy} onClick={() => go("pdf")} className={primaryBtn}>{busy === "pdf" ? "Preparing…" : "Download PDF"}</button></div></div></Modal>
  );
}
