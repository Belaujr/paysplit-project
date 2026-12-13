"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ErrorText, Field, Modal, api, inputCls, outlineBtn, primaryBtn } from "../ui";
import { naira, useDashboard } from "./AppShell";

type Money = { naira: string };
interface Detail { id: string; name: string; category: string; description: string | null; balance: Money; target: Money | null; progressPercent: number | null; totalAllocated: Money; totalMovedToSalary: Money; rule: { id: string; name: string; status: string } | null; recentActivity: { reference: string; type: string; description: string; amount: Money & { kobo: string }; createdAt: string }[] }
const CATS = ["Savings", "Emergency", "Rent", "Bills", "Education", "Travel", "Investment", "Other"];
const KIND: Record<string, string> = { WALLET_ALLOCATION: "Allocated", WALLET_TO_SALARY: "Moved to salary" };
const panel = "rounded-[20px] border border-[#E9EDF2] bg-white p-5";
const card = "rounded-2xl border border-[#E6EEF6] bg-gradient-to-b from-[#EAF5FE] to-white p-4";

export default function WalletDetailView({ id }: { id: string }) {
  const router = useRouter();
  const { reload } = useDashboard();
  const [w, setW] = useState<Detail | null>(null);
  const [rule, setRule] = useState<{ method: string; value: { naira?: string; percent?: string } } | null>(null);
  const [missing, setMissing] = useState(false);
  const [modal, setModal] = useState<null | "edit" | "move">(null);
  const [filter, setFilter] = useState<"ALL" | "WALLET_ALLOCATION" | "WALLET_TO_SALARY">("ALL");

  const load = useCallback(async () => {
    const r = await api(`/api/wallets/${id}`);
    if (!r.ok) return setMissing(true);
    setW(r.data.wallet);
    if (r.data.wallet.rule) { const x = await api(`/api/rules/${r.data.wallet.rule.id}`); if (x.ok) setRule(x.data.rule); } else setRule(null);
  }, [id]);
  useEffect(() => { load(); }, [load]);

  if (missing) return <p className="p-10 text-center text-sm">Wallet not found. <Link href="/destination" className="text-[#33A6F6]">Back to Destinations</Link></p>;
  if (!w) return <p className="p-10 text-center text-sm text-[#667085]">Loading…</p>;
  const rows = w.recentActivity.filter((a) => filter === "ALL" || a.type === filter);

  return (
    <main className="mx-auto max-w-[1240px] px-4 py-6 sm:px-6">
      <h1 className="text-[24px] font-medium">Destinations</h1>
      <p className="mt-1 text-[12px] text-[#667085]"><Link href="/dashboard" className="text-[#33A6F6]">Dashboard</Link> / <Link href="/destination" className="text-[#33A6F6]">Destinations</Link> / {w.name}</p>
      <div className={`${panel} mt-5`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3"><Link href="/destination" aria-label="Back" className="text-lg">←</Link><div><h2 className="text-[16px] font-medium">{w.name}</h2><p className="text-[11px] text-[#667085]">{w.category}</p></div></div>
          <div className="flex gap-2"><button onClick={() => setModal("edit")} className={`${outlineBtn} !h-9 !text-[12px]`}>Edit Wallet</button><button onClick={() => setModal("move")} className={`${primaryBtn} !h-9 !text-[12px]`}>Move</button></div>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className={card}><p className="text-[12px] text-[#667085]">Available Balance</p><p className="mt-3 text-[22px] font-semibold">{naira(w.balance.naira)}</p><p className="text-[11px] text-[#667085]">Available in wallet</p></div>
          <div className={card}><p className="text-[12px] text-[#667085]">Total Allocated</p><p className="mt-3 text-[22px] font-semibold">{naira(w.totalAllocated.naira)}</p><p className="text-[11px] text-[#667085]">Cumulative salary split</p></div>
          <div className={card}><p className="text-[12px] text-[#667085]">Total Moved back</p><p className="mt-3 text-[22px] font-semibold">{naira(w.totalMovedToSalary.naira)}</p><p className="text-[11px] text-[#667085]">Transferred to salary account</p></div>
          <div className={card}><p className="text-[12px] text-[#667085]">Goal Progress Target</p>{w.target ? (<><p className="mt-3 text-[14px] font-semibold">{naira(w.balance.naira)} of {naira(w.target.naira)}</p><div className="mt-2 h-2 rounded-full bg-white"><div className="h-2 rounded-full bg-[#111]" style={{ width: `${Math.min(100, w.progressPercent ?? 0)}%` }} /></div><p className="mt-1 text-[11px] text-[#667085]">{Math.round(w.progressPercent ?? 0)}%. A target only tracks progress; it never locks money.</p></>) : <p className="mt-3 text-[13px] text-[#667085]">No target set</p>}</div>
        </div>

        <div className="mt-5 rounded-2xl border border-[#E9EDF2] p-4"><p className="text-[13px] font-medium">Linked Rule</p>
          {w.rule && rule ? (<div className="mt-2 flex flex-wrap items-center justify-between gap-3 text-[13px]"><span><span className="text-[#667085]">Allocation Method/Value:</span> <b>{rule.method === "FIXED" ? naira(rule.value.naira!) : `${rule.value.percent}%`}</b> <span className="ml-2 rounded-full bg-[#F2F4F7] px-2 py-0.5 text-[11px]">{w.rule.status.toLowerCase()}</span></span><Link href={`/split-rules?edit=${w.rule.id}`} className={`${outlineBtn} grid !h-9 place-items-center !text-[12px]`}>Reconfigure Rule</Link></div>)
            : (<div className="mt-2 flex flex-wrap items-center justify-between gap-3 text-[13px]"><span className="text-[#667085]">No split rule yet. Salary won&rsquo;t reach this wallet until you add one.</span><Link href={`/split-rules?new=WALLET:${w.id}`} className={`${primaryBtn} grid !h-9 place-items-center !text-[12px]`}>Create Rule</Link></div>)}</div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-2"><p className="text-[14px]">Wallet Transaction History</p>
          <div className="rounded-lg bg-[#F2F4F7] p-1 text-[12px]">{([["ALL", "All"], ["WALLET_ALLOCATION", "Allocated"], ["WALLET_TO_SALARY", "Moved"]] as const).map(([k, l]) => <button key={k} onClick={() => setFilter(k)} className={`rounded-md px-3 py-1 ${filter === k ? "bg-white font-medium shadow-sm" : "text-[#667085]"}`}>{l}</button>)}</div></div>
        {rows.length === 0 ? <p className="py-10 text-center text-[13px] text-[#667085]">No activity yet.</p> : (
          <div className="mt-3 overflow-x-auto"><table className="w-full min-w-[560px] text-left text-[13px]"><thead className="text-[12px] text-[#667085]"><tr><th className="py-2 font-normal">Reference</th><th className="font-normal">Description</th><th className="font-normal">Type</th><th className="font-normal">Date</th><th className="text-right font-normal">Amount</th></tr></thead><tbody>
            {rows.map((a) => (<tr key={a.reference} className="border-t"><td className="py-3 text-[12px]">{a.reference.slice(0, 22)}</td><td>{a.description}</td><td>{KIND[a.type] ?? a.type}</td><td>{new Date(a.createdAt).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" })}</td><td className={`text-right ${Number(a.amount.kobo) >= 0 ? "text-green-600" : "text-[#33A6F6]"}`}>{Number(a.amount.kobo) >= 0 ? "+" : "-"}{naira(String(Math.abs(Number(a.amount.naira))))}</td></tr>))}</tbody></table></div>)}
        <p className="mt-3 text-[11px] text-[#667085]">Showing the 10 most recent entries. Full history is on the Transactions page.</p>
      </div>

      {modal === "edit" && <EditModal w={w} onClose={() => setModal(null)} onSaved={async () => { await load(); reload(); }} onDeleted={() => { reload(); router.replace("/destination"); }} />}
      {modal === "move" && <MoveModal w={w} onClose={() => setModal(null)} onDone={async () => { await load(); reload(); }} />}
    </main>
  );
}

function EditModal({ w, onClose, onSaved, onDeleted }: { w: Detail; onClose: () => void; onSaved: () => Promise<void>; onDeleted: () => void }) {
  const [name, setName] = useState(w.name); const [category, setCategory] = useState(w.category);
  const [target, setTarget] = useState(w.target?.naira ?? ""); const [error, setError] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true); setError(null);
    const r = await api(`/api/wallets/${w.id}`, { method: "PATCH", body: { name, category, targetAmount: target.trim() ? target.replace(/,/g, "") : null } }); // empty = remove the target
    setBusy(false);
    if (!r.ok) return setError(r.data.fields ? "Check the target: use a positive number with at most 2 decimals." : r.data.error ?? "Could not save.");
    await onSaved(); onClose();
  }
  async function remove() {
    if (!window.confirm("Delete this wallet? Its history stays on record.")) return;
    const r = await api(`/api/wallets/${w.id}`, { method: "DELETE" });
    if (!r.ok) return setError(r.data.error ?? "Could not delete this wallet.");
    onDeleted();
  }
  return (
    <Modal title="Edit Wallet" onClose={onClose}><div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2"><Field label="Wallet Name" htmlFor="ew-n"><input id="ew-n" value={name} onChange={(e) => setName(e.target.value)} className={inputCls} /></Field>
        <Field label="Category" htmlFor="ew-c"><select id="ew-c" value={category} onChange={(e) => setCategory(e.target.value)} className={inputCls}>{CATS.map((c) => <option key={c}>{c}</option>)}</select></Field></div>
      <Field label="Budget Target Amount (₦). Leave empty for no target" htmlFor="ew-t"><input id="ew-t" inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} className={inputCls} /></Field>
      {error && <ErrorText>{error}</ErrorText>}
      <div className="grid gap-3 sm:grid-cols-2"><button onClick={remove} className={`${outlineBtn} !text-red-600`}>Delete wallet</button><button disabled={busy} onClick={save} className={primaryBtn}>{busy ? "Saving…" : "Save changes"}</button></div></div></Modal>
  );
}

function MoveModal({ w, onClose, onDone }: { w: Detail; onClose: () => void; onDone: () => Promise<void> }) {
  const [amount, setAmount] = useState(""); const [key] = useState(() => crypto.randomUUID()); // one key per open dialog: double-taps can't move money twice
  const [error, setError] = useState<string | null>(null); const [busy, setBusy] = useState(false); const [ok, setOk] = useState(false);
  async function move() {
    setBusy(true); setError(null);
    const r = await api(`/api/wallets/${w.id}/move-to-salary`, { method: "POST", body: { amount: amount.replace(/,/g, "") }, headers: { "Idempotency-Key": key } });
    setBusy(false);
    if (!r.ok) return setError(r.data.error ?? "Could not move the money.");
    await onDone(); setOk(true);
  }
  return (
    <Modal title="Move to Salary Account" onClose={onClose}>
      {ok ? (<div className="space-y-4 text-center"><p className="text-[14px]">Done. {naira(amount.replace(/,/g, ""))} moved to your salary account.</p><button onClick={onClose} className={`${primaryBtn} w-full`}>Close</button></div>) : (
        <div className="space-y-4"><dl className="divide-y rounded-xl border text-[13px]"><div className="flex justify-between p-3"><dt className="text-[#667085]">From</dt><dd className="font-medium">{w.name} ({naira(w.balance.naira)} available)</dd></div><div className="flex justify-between p-3"><dt className="text-[#667085]">To</dt><dd className="font-medium">Your salary account</dd></div></dl>
          <Field label="Amount (₦)" htmlFor="mv-a"><input id="mv-a" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className={inputCls} autoFocus /></Field>
          {error && <ErrorText>{error}</ErrorText>}
          <button disabled={busy || !amount.trim()} onClick={move} className={`${primaryBtn} w-full`}>{busy ? "Moving…" : "Confirm move"}</button></div>)}
    </Modal>
  );
}
