"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ErrorText, Field, Modal, api, inputCls, outlineBtn, primaryBtn } from "../ui";
import { naira, useDashboard } from "./AppShell";

interface Detail { id: string; name: string; category: string; bankName: string; accountNumber: string; accountName: string | null; narration: string | null; createdAt: string; rule: { id: string; name: string; status: string; method: string; value: { naira?: string; percent?: string } } | null; totalAllocated: { naira: string }; transfers: { id: string; ruleName: string; date: string; amount: { naira: string }; status: string; transferStatus: string | null }[] }
const CATS = ["Family", "Personal", "Rent", "Utilities", "Education", "Bills", "Other"];
const panel = "rounded-[20px] border border-[#E9EDF2] bg-white p-5";
const STATUS: Record<string, [string, string]> = { ALLOCATED: ["Success", "bg-green-50 text-green-700"], PENDING: ["Pending", "bg-amber-50 text-amber-700"], FAILED: ["Failed", "bg-red-50 text-red-600"], SKIPPED_INSUFFICIENT_FUNDS: ["Skipped", "bg-[#F2F4F7] text-[#667085]"] };

export default function BeneficiaryDetailView({ id }: { id: string }) {
  const router = useRouter();
  const { reload } = useDashboard();
  const [b, setB] = useState<Detail | null>(null); const [missing, setMissing] = useState(false);
  const [reveal, setReveal] = useState(false); const [editing, setEditing] = useState(false); const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (show = false) => {
    const r = await api(`/api/beneficiaries/${id}${show ? "?reveal=1" : ""}`);
    r.ok ? setB(r.data.beneficiary) : setMissing(true);
  }, [id]);
  useEffect(() => { load(); }, [load]);

  async function remove() {
    if (!window.confirm("Remove this beneficiary? Past transfers stay on record.")) return;
    const r = await api(`/api/beneficiaries/${id}`, { method: "DELETE" });
    if (!r.ok) return setError(r.data.error ?? "Could not remove this beneficiary.");
    reload(); router.replace("/destination");
  }

  if (missing) return <p className="p-10 text-center text-sm">Beneficiary not found. <Link href="/destination" className="text-[#33A6F6]">Back to Destinations</Link></p>;
  if (!b) return <p className="p-10 text-center text-sm text-[#667085]">Loading…</p>;

  return (
    <main className="mx-auto max-w-[1240px] px-4 py-6 sm:px-6">
      <h1 className="text-[24px] font-medium">Destinations</h1>
      <p className="mt-1 text-[12px] text-[#667085]"><Link href="/dashboard" className="text-[#33A6F6]">Dashboard</Link> / <Link href="/destination" className="text-[#33A6F6]">Destinations</Link> / {b.name}</p>
      <div className={`${panel} mt-5`}>
        <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-3"><Link href="/destination" aria-label="Back" className="text-lg">←</Link><h2 className="text-[16px] font-medium">{b.name}</h2></div>
          <div className="flex gap-2"><button onClick={() => setEditing(true)} className={`${outlineBtn} !h-9 !text-[12px]`}>Edit</button><button onClick={remove} className={`${outlineBtn} !h-9 !text-[12px] !text-red-600`}>Remove</button></div></div>
        {error && <div className="mt-3"><ErrorText>{error}</ErrorText></div>}

        <div className="mt-4 grid gap-5 lg:grid-cols-[340px_1fr]">
          <div className="space-y-4">
            <div className="rounded-2xl border border-[#E6EEF6] bg-gradient-to-b from-[#EAF5FE] to-white p-4"><p className="text-[12px] text-[#667085]">Total Allocated</p><p className="mt-3 text-[24px] font-semibold">{naira(b.totalAllocated.naira)}</p><p className="text-[11px] text-[#667085]">Confirmed transfers from your salary</p></div>
            <div className="rounded-2xl border border-[#E9EDF2] p-4 text-[13px]"><p className="font-medium">Linked Rule</p>
              {b.rule ? (<><p className="mt-2"><span className="text-[#667085]">Allocation Method &amp; Value</span><br /><b>{b.rule.method === "FIXED" ? naira(b.rule.value.naira!) : `${b.rule.value.percent}%`}</b> <span className="ml-1 rounded-full bg-[#F2F4F7] px-2 py-0.5 text-[11px]">{b.rule.status.toLowerCase()}</span></p><Link href={`/split-rules?edit=${b.rule.id}`} className={`${outlineBtn} mt-3 grid !h-9 place-items-center !text-[12px]`}>Reconfigure Rule</Link></>)
                : (<><p className="mt-2 text-[#667085]">No split rule yet.</p><Link href={`/split-rules?new=BENEFICIARY:${b.id}`} className={`${primaryBtn} mt-3 grid !h-9 place-items-center !text-[12px]`}>Create Rule</Link></>)}</div>
            <div className="rounded-2xl border border-[#E9EDF2] p-4 text-[13px]">
              <p className="text-[11px] text-[#667085]">Account Number</p><p className="flex items-center gap-2 text-[22px] font-semibold">{b.accountNumber}<button onClick={() => { const next = !reveal; setReveal(next); load(next); }} className="text-[12px] font-normal text-[#33A6F6]">{reveal ? "Hide" : "Show"}</button></p>
              {[["Account Name", b.accountName ?? "-"], ["Bank Name", b.bankName], ["Category", b.category], ["Narration", b.narration ?? "-"]].map(([k, v]) => <div key={k} className="mt-2"><p className="text-[11px] text-[#667085]">{k}</p><p className="font-medium">{v}</p></div>)}</div>
          </div>
          <div className="rounded-2xl border border-[#E9EDF2] p-4"><p className="text-[14px]">Transfer History</p>
            {b.transfers.length === 0 ? <p className="py-10 text-center text-[13px] text-[#667085]">No transfers yet.</p> : (
              <div className="mt-3 overflow-x-auto"><table className="w-full min-w-[420px] text-left text-[13px]"><thead className="text-[12px] text-[#667085]"><tr><th className="py-2 font-normal">Rule</th><th className="font-normal">Date</th><th className="font-normal">Status</th><th className="text-right font-normal">Amount</th></tr></thead><tbody>
                {b.transfers.map((t) => { const [label, cls] = STATUS[t.status] ?? [t.status, ""]; return (<tr key={t.id} className="border-t"><td className="py-3">{t.ruleName}</td><td>{new Date(t.date).toLocaleDateString("en-NG", { dateStyle: "medium" })}</td><td><span className={`rounded-full px-2 py-0.5 text-[11px] ${cls}`}>{label}</span></td><td className="text-right text-red-600">-{naira(t.amount.naira)}</td></tr>); })}</tbody></table></div>)}
          </div>
        </div>
      </div>
      {editing && <EditModal b={b} onClose={() => setEditing(false)} onSaved={async () => { await load(reveal); }} />}
    </main>
  );
}

function EditModal({ b, onClose, onSaved }: { b: Detail; onClose: () => void; onSaved: () => Promise<void> }) {
  const [name, setName] = useState(b.name); const [category, setCategory] = useState(b.category); const [narration, setNarration] = useState(b.narration ?? "");
  const [error, setError] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true); setError(null);
    const r = await api(`/api/beneficiaries/${b.id}`, { method: "PATCH", body: { name, category, narration: narration.trim() || null } });
    setBusy(false);
    if (!r.ok) return setError(r.data.error ?? "Could not save the changes.");
    await onSaved(); onClose();
  }
  return (
    <Modal title="Edit Beneficiary" onClose={onClose}><div className="space-y-4">
      <Field label="Beneficiary name" htmlFor="eb-n"><input id="eb-n" value={name} onChange={(e) => setName(e.target.value)} className={inputCls} /></Field>
      <Field label="Category" htmlFor="eb-c"><select id="eb-c" value={category} onChange={(e) => setCategory(e.target.value)} className={inputCls}>{CATS.map((c) => <option key={c}>{c}</option>)}</select></Field>
      <Field label="Payment Narration (optional)" htmlFor="eb-r"><input id="eb-r" value={narration} maxLength={100} onChange={(e) => setNarration(e.target.value)} className={inputCls} /></Field>
      <p className="text-[12px] text-[#667085]">To change the bank or account number, remove this beneficiary and add a new one.</p>
      {error && <ErrorText>{error}</ErrorText>}
      <button disabled={busy} onClick={save} className={`${primaryBtn} w-full`}>{busy ? "Saving…" : "Save changes"}</button></div></Modal>
  );
}
