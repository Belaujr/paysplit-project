"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api } from "../ui";
import { naira } from "./AdminShell";
import { PayInModal } from "./AdminUsers";

const panel = "rounded-[20px] border border-[#E9EDF2] bg-white p-5";
const card = "rounded-2xl border border-[#E6EEF6] bg-gradient-to-b from-[#EAF5FE] to-white p-4";
const TABS = [["tx", "Transactions"], ["split", "Split"], ["wallets", "Wallets"], ["bens", "Beneficiary"], ["profile", "Profile & Verification"]] as const;
const when = (d: string) => new Date(d).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" });
const ord = (n: number) => `${n}${["th", "st", "nd", "rd"][(n % 100 >> 3) ^ 1 && n % 10 < 4 ? n % 10 : 0]}`;
const ITEM: Record<string, string> = { ALLOCATED: "Done", PENDING: "Pending", FAILED: "Failed", SKIPPED_INSUFFICIENT_FUNDS: "Skipped: insufficient funds" };
const STAT: Record<string, string> = { SUCCESS: "bg-green-50 text-green-700", PENDING: "bg-amber-50 text-amber-700", FAILED: "bg-red-50 text-red-600", REVERSED: "bg-[#F2F4F7] text-[#667085]" };
const KYC: Record<string, string> = { NOT_STARTED: "Not started", IN_PROGRESS: "In progress", PENDING_REVIEW: "Pending review", ACTION_REQUIRED: "Action required", APPROVED: "Approved", REJECTED: "Rejected", REVERIFICATION_REQUIRED: "Re-verification required" };
const Empty = ({ t }: { t: string }) => <p className="py-10 text-center text-[13px] text-[#667085]">{t}</p>;

export default function AdminUserDetail({ id }: { id: string }) {
  const [d, setD] = useState<any>(null); const [missing, setMissing] = useState(false);
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("tx"); const [pay, setPay] = useState(false);
  const load = useCallback(async () => { const r = await api(`/api/admin/users/${id}`); r.ok ? setD(r.data) : setMissing(true); }, [id]);
  useEffect(() => { load(); }, [load]);

  if (missing) return <p className="p-10 text-center text-sm">User not found. <Link href="/admin/users" className="text-[#33A6F6]">Back to users</Link></p>;
  if (!d) return <p className="p-10 text-center text-sm text-[#667085]">Loading…</p>;
  const u = d.user, verified = u.kycStatus === "APPROVED";

  return (
    <main className="mx-auto max-w-[1240px] px-4 py-6 sm:px-6">
      <h1 className="text-[24px] font-medium">Users</h1>
      <p className="mt-1 text-[12px] text-[#667085]"><Link href="/admin" className="text-[#33A6F6]">Dashboard</Link> / <Link href="/admin/users" className="text-[#33A6F6]">Manage Users</Link> / {u.name}</p>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-gradient-to-b from-[#EAF5FE] to-white p-5">
        <div className="flex items-center gap-4"><span className="grid h-14 w-14 place-items-center rounded-full bg-[#33A6F6] text-xl text-white">{u.name[0]}</span>
          <div><p className="flex items-center gap-2 text-[20px] font-medium">{u.name}<span className={`rounded-full px-2 py-0.5 text-[11px] ${verified ? "bg-green-50 text-green-700" : "bg-amber-50 text-amber-700"}`}>{verified ? "Verified" : KYC[u.kycStatus] ?? "Unverified"}</span></p><p className="text-[12px] text-[#667085]">{u.email} · Country: {u.country ?? "–"} · Joined {new Date(u.joined).toLocaleDateString("en-NG", { dateStyle: "medium" })}</p></div></div>
        {d.canPayIn ? <button onClick={() => setPay(true)} className="rounded-xl bg-[#33A6F6] px-4 py-2.5 text-[13px] font-medium text-white">Pay salary</button> : <span className="rounded-lg bg-[#F2F4F7] px-3 py-2 text-[12px] text-[#667085]">Can&rsquo;t receive a test pay-in: {d.payInBlockedReason}</span>}
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className={card}><p className="text-[12px] text-[#667085]">Active Wallets</p><p className="mt-3 text-[26px] font-semibold">{d.counts.wallets}</p><p className="text-[11px] text-[#667085]">Cumulative balance: {naira(d.walletsTotal.naira)}</p></div>
        <div className={card}><p className="text-[12px] text-[#667085]">Saved Beneficiaries</p><p className="mt-3 text-[26px] font-semibold">{d.counts.beneficiaries}</p></div>
        <div className={card}><p className="text-[12px] text-[#667085]">Active Split Rules</p><p className="mt-3 text-[26px] font-semibold">{d.counts.activeRules}</p></div>
        <div className={card}><p className="text-[12px] text-[#667085]">Expected Salary Date</p><p className="mt-3 text-[26px] font-semibold">{u.expectedSalaryDay ? `${ord(u.expectedSalaryDay)} of month` : "Not set"}</p><p className="text-[11px] text-[#667085]">An estimate, not a receipt</p></div>
      </div>

      <div className={`${panel} mt-5`}>
        <div className="flex flex-wrap gap-1 rounded-lg bg-[#F2F4F7] p-1 text-[12px]" role="tablist">{TABS.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`rounded-md px-3 py-1.5 ${tab === k ? "bg-white font-medium shadow-sm" : "text-[#667085]"}`}>{l}</button>)}</div>

        {tab === "tx" && (d.transactions.length === 0 ? <Empty t="No transactions yet." /> : <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[640px] text-left text-[13px]"><thead className="text-[12px] text-[#667085]"><tr><th className="py-2 font-normal">Reference</th><th className="font-normal">Destination</th><th className="font-normal">Category</th><th className="font-normal">Date</th><th className="font-normal">Status</th><th className="text-right font-normal">Amount</th></tr></thead><tbody>
          {d.transactions.map((t: any) => <tr key={t.id} className="border-t"><td className="py-3 text-[12px]">{t.reference}</td><td>{t.destination}</td><td>{t.category}</td><td>{when(t.date)}</td><td><span className={`rounded-full px-2 py-0.5 text-[11px] ${STAT[t.status] ?? ""}`}>{t.status.toLowerCase()}</span></td><td className="text-right">{BigInt(t.amount.kobo) >= 0n ? "+" : "-"}{naira(t.amount.naira.replace("-", ""))}</td></tr>)}</tbody></table><p className="mt-2 text-[11px] text-[#667085]">Latest 20 entries.</p></div>)}

        {tab === "split" && (<div className="mt-4 space-y-6">
          <div><p className="mb-2 text-[13px] font-medium">Rules</p>{d.rules.length === 0 ? <Empty t="No split rules." /> : <table className="w-full text-left text-[13px]"><thead className="text-[12px] text-[#667085]"><tr><th className="py-2 font-normal">Priority</th><th className="font-normal">Rule</th><th className="font-normal">Destination</th><th className="font-normal">Method</th><th className="font-normal">Status</th></tr></thead><tbody>{d.rules.map((r: any) => <tr key={r.id} className="border-t"><td className="py-3">{r.priority}</td><td>{r.name}</td><td>{r.destinationName}</td><td>{r.method === "FIXED" ? naira(r.value.naira) : `${r.value.percent}%`}</td><td>{r.status.toLowerCase()}</td></tr>)}</tbody></table>}</div>
          <div><p className="mb-2 text-[13px] font-medium">Split runs (what actually happened)</p>{d.executions.length === 0 ? <Empty t="No splits have run yet." /> : <div className="space-y-3">{d.executions.map((e: any) => <details key={e.id} className="rounded-xl border p-3 text-[13px]"><summary className="cursor-pointer">{when(e.date)} · {e.trigger.toLowerCase()} · <b>{e.status.replace(/_/g, " ").toLowerCase()}</b> · salary {naira(e.salaryAmount.naira)} · left {naira(e.remainder.naira)}</summary>
            <ul className="mt-3 divide-y">{e.items.map((i: any) => <li key={i.id} className="flex justify-between gap-3 py-2"><span>{i.priority}. {i.ruleName}<br /><small className="text-[#667085]">{ITEM[i.status] ?? i.status}{i.reason ? ` (${i.reason})` : ""}{i.transferStatus ? ` · transfer ${i.transferStatus.toLowerCase()}` : ""}</small></span><span className="text-right">{naira(i.allocated.naira)}<br /><small className="text-[#667085]">asked {naira(i.requested.naira)}</small></span></li>)}</ul></details>)}</div>}</div></div>)}

        {tab === "wallets" && (d.wallets.length === 0 ? <Empty t="No wallets." /> : <div className="mt-4 grid gap-3 md:grid-cols-3">{d.wallets.map((w: any) => <div key={w.id} className="rounded-2xl border p-4 text-[13px]"><div className="flex justify-between"><span className="font-medium">{w.name}</span><b>{naira(w.balance.naira)}</b></div><p className="text-[11px] text-[#667085]">{w.category}{w.target ? ` · target ${naira(w.target.naira)}` : ""}</p></div>)}</div>)}

        {tab === "bens" && (d.beneficiaries.length === 0 ? <Empty t="No beneficiaries." /> : <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[520px] text-left text-[13px]"><thead className="text-[12px] text-[#667085]"><tr><th className="py-2 font-normal">Recipient</th><th className="font-normal">Bank</th><th className="font-normal">Account (masked)</th><th className="font-normal">Category</th><th className="font-normal">Rule</th></tr></thead><tbody>{d.beneficiaries.map((b: any) => <tr key={b.id} className="border-t"><td className="py-3">{b.name}</td><td>{b.bankName}</td><td>{b.accountNumber}</td><td>{b.category}</td><td>{b.hasRule ? "Yes" : "No"}</td></tr>)}</tbody></table></div>)}

        {tab === "profile" && (<div className="mt-4 grid gap-5 lg:grid-cols-2">
          <div className="rounded-2xl border p-4 text-[13px]"><p className="font-medium">Account Details</p>{d.salaryAccount ? <><p className="mt-3 text-[11px] text-[#667085]">Account Number</p><p className="text-[24px] font-semibold">{d.salaryAccount.accountNumber}</p><p className="mt-2 text-[11px] text-[#667085]">Account Name</p><p>{d.salaryAccount.accountName}</p><p className="mt-2 text-[11px] text-[#667085]">Bank</p><p>{d.salaryAccount.bankName}</p></> : <p className="mt-3 text-[#667085]">No salary account yet.</p>}
            <p className="mt-5 font-medium">Other Details</p><p className="mt-2 text-[11px] text-[#667085]">Email</p><p>{u.email} {u.emailVerified ? "(verified)" : "(not verified)"}</p><p className="mt-2 text-[11px] text-[#667085]">Phone</p><p>{u.phone ?? "–"}</p></div>
          <div className="rounded-2xl border p-4 text-[13px]"><p className="font-medium">KYC Verification</p><p className="mt-3">Status: <b>{KYC[u.kycStatus] ?? u.kycStatus}</b></p><p className="mt-2 text-[12px] text-[#667085]">Identity numbers and selfies are held by the verification provider and are not shown here.</p>
            <p className="mt-5 font-medium">Recent salary payments</p>{d.salaryPayments.length === 0 ? <p className="mt-2 text-[#667085]">None.</p> : <ul className="mt-2 divide-y">{d.salaryPayments.map((p: any) => <li key={p.id} className="flex justify-between py-2"><span className="text-[12px]">{when(p.date)}{p.isTest && <span className="ml-1 rounded bg-amber-50 px-1 text-[10px] text-amber-700">TEST</span>}</span><b>{naira(p.amount.naira)}</b></li>)}</ul>}</div>
        </div>)}
      </div>
      {pay && <PayInModal user={{ id: u.id, name: u.name, lastSalary: d.salaryPayments[0]?.amount ?? null }} onClose={() => setPay(false)} onDone={load} />}
    </main>
  );
}
