"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ErrorText, Field, Modal, api, inputCls, outlineBtn, primaryBtn } from "../ui";
import { naira } from "./AdminShell";

interface Row { id: string; name: string; email: string; country: string | null; joined: string; kycStatus: string; salaryAccount: { bankName: string | null; accountNumber: string } | null; totalPaid: { naira: string }; expectedSalaryDay: number | null; lastSalary: { naira: string } | null; canPayIn: boolean; payInBlockedReason: string | null }
const panel = "rounded-[20px] border border-[#E9EDF2] bg-white p-5";
const card = "rounded-2xl border border-[#E6EEF6] bg-gradient-to-b from-[#EAF5FE] to-white p-4";
const ord = (n: number) => `${n}${["th", "st", "nd", "rd"][(n % 100 >> 3) ^ 1 && n % 10 < 4 ? n % 10 : 0]}`;
const day = (d: string) => new Date(d).toLocaleDateString("en-NG", { month: "short", day: "numeric", year: "numeric" });
const KYC: Record<string, [string, string]> = { APPROVED: ["Verified", "text-green-700"], PENDING_REVIEW: ["In review", "text-amber-700"], REJECTED: ["Rejected", "text-red-600"] };

export default function AdminUsers() {
  const [stats, setStats] = useState<{ totalUsers: number; verifiedUsers: number; unverifiedUsers: number; verificationRate: number; pendingReview: number } | null>(null);
  const [data, setData] = useState<{ rows: Row[]; total: number; pageSize: number } | null>(null);
  const [q, setQ] = useState(""); const [dq, setDq] = useState(""); const [filter, setFilter] = useState(""); const [page, setPage] = useState(1);
  const [payFor, setPayFor] = useState<Row | null>(null);
  const [runsKey, setRunsKey] = useState(0);

  useEffect(() => { const t = setTimeout(() => { setDq(q); setPage(1); }, 300); return () => clearTimeout(t); }, [q]);
  const load = useCallback(async () => {
    const p = new URLSearchParams({ page: String(page) }); if (dq) p.set("q", dq); if (filter) p.set("filter", filter);
    const [u, s] = await Promise.all([api(`/api/admin/users?${p}`), api("/api/admin/overview")]);
    if (u.ok) setData(u.data); if (s.ok) setStats(s.data);
  }, [page, dq, filter]);
  useEffect(() => { load(); }, [load]);
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <main className="mx-auto max-w-[1240px] px-4 py-6 sm:px-6">
      <h1 className="text-[24px] font-medium">Users</h1>
      <p className="mt-1 text-[12px] text-[#667085]"><Link href="/admin" className="text-[#33A6F6]">Dashboard</Link> / Manage Users</p>
      <div className="mt-5 grid gap-3 sm:grid-cols-3">
        <div className={card}><p className="text-[12px] text-[#667085]">Total Users</p><p className="mt-3 text-[26px] font-semibold">{stats?.totalUsers ?? "–"}</p><p className="text-[11px] text-[#667085]">Registered users</p></div>
        <div className={card}><p className="text-[12px] text-[#667085]">Verified Users</p><p className="mt-3 text-[26px] font-semibold">{stats?.verifiedUsers ?? "–"}</p><p className="text-[11px] text-[#667085]">{stats?.verificationRate ?? 0}% verification rate</p></div>
        <div className={card}><p className="text-[12px] text-[#667085]">Unverified Users</p><p className="mt-3 text-[26px] font-semibold">{stats?.unverifiedUsers ?? "–"}</p><p className="text-[11px] text-[#667085]">{stats?.pendingReview ?? 0} pending compliance review</p></div>
      </div>

      <div className={`${panel} mt-5`}>
        <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-[14px]">All Employees</p>
          <div className="flex items-center gap-2"><input aria-label="Search users" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name or email" className="h-9 w-48 rounded-lg border border-[#E4E7EC] px-3 text-[13px] outline-none focus:border-[#33A6F6]" />
            <div className="rounded-lg bg-[#F2F4F7] p-1 text-[12px]">{([["", "All"], ["verified", "Verified"], ["unverified", "Unverified"]] as const).map(([k, l]) => <button key={k} onClick={() => { setFilter(k); setPage(1); }} className={`rounded-md px-3 py-1 ${filter === k ? "bg-white font-medium shadow-sm" : "text-[#667085]"}`}>{l}</button>)}</div></div></div>

        {data === null ? <p className="py-12 text-center text-sm text-[#667085]">Loading…</p> : data.rows.length === 0 ? <p className="py-12 text-center text-[13px] text-[#667085]">No users match.</p> : (
          <div className="mt-3 overflow-x-auto"><table className="w-full min-w-[980px] text-left text-[13px]"><thead className="text-[12px] text-[#667085]"><tr><th className="py-2 font-normal">Employee</th><th className="font-normal">Country</th><th className="font-normal">Date joined</th><th className="font-normal">KYC Verification</th><th className="font-normal">Salary Account</th><th className="font-normal">Total paid</th><th className="font-normal">Pay date</th><th className="font-normal">Last salary</th><th className="text-right font-normal">Action</th></tr></thead><tbody>
            {data.rows.map((u) => { const [label, cls] = KYC[u.kycStatus] ?? ["Unverified", "text-[#667085]"]; return (
              <tr key={u.id} className="border-t"><td className="py-3"><Link href={`/admin/users/${u.id}`} className="hover:text-[#33A6F6]">{u.name}</Link><br /><small className="text-[#667085]">{u.email}</small></td><td>{u.country ?? "–"}</td><td>{day(u.joined)}</td><td className={cls}>{label}</td>
                <td className="text-[12px]">{u.salaryAccount ? <>{u.salaryAccount.bankName}<br />{u.salaryAccount.accountNumber}</> : <span className="text-[#98A2B3]">None yet</span>}</td><td>{naira(u.totalPaid.naira)}</td><td>{u.expectedSalaryDay ? ord(u.expectedSalaryDay) : "–"}</td><td>{u.lastSalary ? naira(u.lastSalary.naira) : "–"}</td>
                <td className="text-right">{u.canPayIn ? <button onClick={() => setPayFor(u)} className="rounded-lg bg-[#33A6F6] px-3 py-1.5 text-[12px] font-medium text-white">Pay salary</button> : <span className="text-[11px] text-[#98A2B3]" title={u.payInBlockedReason ?? ""}>{u.payInBlockedReason}</span>}<Link href={`/admin/users/${u.id}`} aria-label={`View ${u.name}`} className="ml-3 text-[#667085]">👁</Link></td></tr>); })}</tbody></table></div>)}

        {data && data.total > 0 && <div className="mt-4 flex items-center justify-between text-[12px] text-[#667085]"><span>Showing {data.rows.length} of {data.total} users</span><span className="flex items-center gap-3"><button disabled={page <= 1} onClick={() => setPage(page - 1)} className="rounded-lg border px-3 py-1 disabled:opacity-40">‹ Previous</button>Page {page} of {pages}<button disabled={page >= pages} onClick={() => setPage(page + 1)} className="rounded-lg border px-3 py-1 disabled:opacity-40">Next ›</button></span></div>}
      </div>
      <TestRuns refreshKey={runsKey} />
      {payFor && <PayInModal user={payFor} onClose={() => setPayFor(null)} onDone={() => { load(); setRunsKey((k) => k + 1); }} />}
    </main>
  );
}

const ITEM: Record<string, string> = { ALLOCATED: "Done", PENDING: "Pending", FAILED: "Failed", SKIPPED_INSUFFICIENT_FUNDS: "Skipped: insufficient funds" };

export function PayInModal({ user, onClose, onDone }: { user: { id: string; name: string; lastSalary?: { naira: string } | null }; onClose: () => void; onDone: () => void }) {
  const [detail, setDetail] = useState<any>(null); const [amount, setAmount] = useState(user.lastSalary?.naira ?? "");
  const [busy, setBusy] = useState(false); const [error, setError] = useState<string | null>(null); const [result, setResult] = useState<any>(null);
  useEffect(() => { api(`/api/admin/users/${user.id}`).then((r) => (r.ok ? setDetail(r.data) : setError(r.data.error ?? "Could not load this user."))); }, [user.id]);
  const rules = (detail?.rules ?? []).filter((r: any) => r.status === "ACTIVE");

  async function send() {
    setBusy(true); setError(null);
    const r = await api("/api/admin/pay-in", { method: "POST", body: { userId: user.id, amountNaira: amount.replace(/,/g, "") } });
    setBusy(false);
    if (!r.ok) return setError(r.data.error ?? "The test pay-in failed.");
    setResult(r.data); onDone();
  }
  return (
    <Modal title={result ? "Pay-in result" : `Test salary for ${user.name}`} onClose={onClose}>
      {error && <div className="mb-3"><ErrorText>{error}</ErrorText></div>}
      {!result && (<div className="space-y-4">
        <div className="rounded-xl bg-[#F9FAFB] p-3 text-[13px]"><p className="text-[11px] text-[#667085]">Salary account</p><p className="font-medium">{detail?.salaryAccount ? `${detail.salaryAccount.bankName} · ${detail.salaryAccount.accountNumber}` : "Loading…"}</p></div>
        <div><p className="mb-1.5 text-[12px] font-medium text-[#344054]">Active split rules (these will run)</p>
          {!detail ? <p className="text-[12px] text-[#667085]">Loading…</p> : rules.length === 0 ? <p className="rounded-lg bg-amber-50 p-3 text-[12px] text-amber-800">This user has no active rules. The salary will be received but nothing will be split.</p> :
            <ul className="divide-y rounded-xl border text-[13px]">{rules.map((r: any) => <li key={r.id} className="flex justify-between p-3"><span>{r.priority}. {r.name}<br /><small className="text-[#667085]">{r.destinationName}</small></span><b>{r.method === "FIXED" ? naira(r.value.naira) : `${r.value.percent}%`}</b></li>)}</ul>}</div>
        <Field label="Salary amount (₦)" htmlFor="pi-a"><input id="pi-a" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className={inputCls} autoFocus /></Field>
        <p className="text-[12px] text-[#667085]">This sends a signed test event through the same path as a real salary. It is recorded as a test and never counted as real salary.</p>
        <div className="grid gap-3 sm:grid-cols-2"><button onClick={onClose} className={outlineBtn}>Cancel</button><button disabled={busy || !amount.trim() || !detail} onClick={send} className={primaryBtn}>{busy ? "Waiting for confirmation…" : "Send test pay-in"}</button></div></div>)}

      {result && <div className="space-y-4"><ResultView result={result} /><button onClick={onClose} className={`${primaryBtn} w-full`}>Done</button></div>}
    </Modal>
  );
}

/** What a pay-in did: confirmed salary, then each rule's requested vs allocated amount and any skip reason (FR-32). */
function ResultView({ result }: { result: any }) {
  return (<div className="space-y-4">
    <p className="text-[13px]">{result.received === false ? "The event was accepted, but no salary record was created. Check the webhook logs." : <>Salary of <b>{naira(result.amount.naira)}</b> was <b>confirmed</b>.</>}</p>
    {result.note && <p className="rounded-lg bg-amber-50 p-3 text-[12px] text-amber-800">{result.note}</p>}
    {result.execution ? (<>
      <p className="text-[13px]">Split status: <b>{result.execution.status.replace(/_/g, " ").toLowerCase()}</b> · left in salary account: <b>{naira(result.execution.remainder.naira)}</b></p>
      <ul className="divide-y rounded-xl border text-[13px]">{result.execution.items.map((i: any) => <li key={i.id} className="flex justify-between gap-3 p-3"><span>{i.priority}. {i.ruleName}<br /><small className="text-[#667085]">{ITEM[i.status] ?? i.status}{i.transferStatus ? ` · transfer ${i.transferStatus.toLowerCase()}` : ""}</small></span><span className="text-right"><b>{naira(i.allocated.naira)}</b><br /><small className="text-[#667085]">asked {naira(i.requested.naira)}</small></span></li>)}</ul></>) : null}
    <p className="text-[11px] text-[#98A2B3]">Reference: {result.reference}</p>
  </div>);
}

/** History of admin-initiated runs. Click one to inspect it (FR-32). */
function TestRuns({ refreshKey }: { refreshKey: number }) {
  const [runs, setRuns] = useState<any[] | null>(null); const [open, setOpen] = useState<any>(null);
  useEffect(() => { api("/api/admin/pay-ins").then((r) => setRuns(r.ok ? r.data.runs : [])); }, [refreshKey]);
  return (
    <div className={`${panel} mt-5`}><p className="text-[14px]">Admin test runs</p>
      {runs === null ? <p className="py-8 text-center text-sm text-[#667085]">Loading…</p> : runs.length === 0 ? <p className="py-8 text-center text-[13px] text-[#667085]">No admin test runs yet.</p> : (
        <div className="mt-3 overflow-x-auto"><table className="w-full min-w-[620px] text-left text-[13px]"><thead className="text-[12px] text-[#667085]"><tr><th className="py-2 font-normal">Date</th><th className="font-normal">User</th><th className="font-normal">Amount</th><th className="font-normal">Result</th><th className="font-normal">Split</th><th /></tr></thead><tbody>
          {runs.map((r) => <tr key={r.id} className="border-t"><td className="py-3">{new Date(r.date).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" })}</td><td>{r.userName}</td><td>{naira(r.amount.naira)}</td><td><span className={`rounded-full px-2 py-0.5 text-[11px] ${r.result === "CONFIRMED" ? "bg-green-50 text-green-700" : r.result === "SUBMITTED" ? "bg-amber-50 text-amber-700" : "bg-red-50 text-red-600"}`}>{r.result === "CONFIRMED" ? "Confirmed" : r.result === "SUBMITTED" ? "Pending" : "Failed"}</span></td><td>{r.execution ? r.execution.status.replace(/_/g, " ").toLowerCase() : "–"}</td><td className="text-right"><button onClick={() => setOpen(r)} className="text-[12px] text-[#33A6F6]">View</button></td></tr>)}</tbody></table></div>)}
      {open && <Modal title="Test run details" onClose={() => setOpen(null)}><ResultView result={{ ...open, received: open.result === "CONFIRMED" }} /></Modal>}
    </div>
  );
}
