"use client";
import Link from "next/link";
import { useState } from "react";
import { naira, useDashboard } from "./AppShell";

const card = "rounded-2xl border border-[#E6EEF6] bg-gradient-to-b from-[#EAF5FE] to-white p-4";
const panel = "rounded-[20px] border border-[#E9EDF2] bg-white p-5";
const label = (m: string) => new Date(m + "-01").toLocaleString("en", { month: "short", year: "2-digit", timeZone: "UTC" });
const TYPE: Record<string, string> = { SALARY_RECEIPT: "Salary", WALLET_ALLOCATION: "Wallet", BENEFICIARY_TRANSFER: "Beneficiary", WALLET_TO_SALARY: "Moved back", TRANSFER_REVERSAL: "Reversal" };
const STATUS: Record<string, string> = { SUCCESS: "Success", PENDING: "Pending", FAILED: "Failed", REVERSED: "Reversed" };

export default function DashboardView() {
  const { data } = useDashboard();
  const [hidden, setHidden] = useState(false);
  if (!data) return <p className="p-10 text-center text-sm text-[#667085]">Loading…</p>;

  const today = new Date().toLocaleDateString("en-NG", { weekday: "long", year: "numeric", month: "long", day: "numeric" });
  const hour = new Date().getHours();
  const hello = hour < 12 ? "Good Morning" : hour < 17 ? "Good Afternoon" : "Good Evening";
  const live = data.onboarding.complete;
  const max = Math.max(1, ...data.chart.flatMap((c) => [Number(c.inflow.naira), Number(c.outflow.naira)]));
  const remainingPct = Number(data.salaryReceived.kobo) > 0 ? Math.max(0, Math.min(100, (Number(data.partition.remaining.kobo) / Number(data.salaryReceived.kobo)) * 100)) : 0;

  return (<>
    <section className="text-white" style={{ background: "radial-gradient(ellipse 60% 120% at 0% 100%,#0F3552,transparent 70%),linear-gradient(180deg,#030405,#0B0E12)" }}>
      <div className="mx-auto flex min-h-[200px] max-w-[1240px] flex-wrap items-end justify-between gap-4 px-4 py-6 sm:px-6">
        <div><h1 className="text-[26px] font-medium sm:text-[30px]" style={{ fontFamily: "Arial,Helvetica,sans-serif" }}>{hello}, {data.user.firstName}!</h1><p className="mt-1 text-[12px] text-white/70">{today}</p></div>
        <div className="order-last w-full rounded-2xl border border-white/10 bg-[#07141F]/80 p-4 sm:order-none sm:w-[300px]">
          <div className="flex justify-between text-[12px]"><span>🔔 Notification</span></div>
          <p className="mt-4 text-[13px] leading-5">{data.onboarding.complete ? (data.recent[0] ? `Latest: ${data.recent[0].description} (${naira(data.recent[0].amount.naira)})` : "You’re all set. Your next salary will be split automatically.") : "Welcome to PaySplit. Your next step is to complete onboarding."}</p>
        </div>
        <div className="flex gap-2"><Link href="/transactions" className="grid h-11 place-items-center rounded-xl border border-white/20 px-5 text-[13px]">Export ⇪</Link><Link href="/destination?create=wallet" className="grid h-11 place-items-center rounded-xl bg-[#33A6F6] px-5 text-[13px] font-medium">+ Create Wallet</Link></div>
      </div>
    </section>

    <main className="mx-auto max-w-[1240px] space-y-5 px-4 py-6 sm:px-6">
      {!live && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#D6EBFB] bg-[#F3FAFF] p-4">
          <div><p className="text-[13px] font-medium text-[#1D8FE0]">Complete Onboarding</p><p className="text-[12px] text-[#667085]">Verify your account to unlock splitting and get a dedicated account number.</p></div>
          <button onClick={() => window.dispatchEvent(new Event("open-onboarding"))} className="h-11 rounded-xl bg-[#33A6F6] px-5 text-[14px] font-medium text-white">Complete Onboarding →</button>
        </div>)}

      <div className="grid gap-5 lg:grid-cols-[1fr_2fr]">
        <div className="self-end">
          <p className="text-[12px] text-[#667085]">Salary Account Balance</p>
          <p className="mt-1 flex items-center gap-2 text-[34px] font-semibold"><span className={hidden ? "blur-md" : ""}>{naira(data.balance.naira)}</span><button onClick={() => setHidden((h) => !h)} aria-label={hidden ? "Show balance" : "Hide balance"} className="text-lg text-[#667085]">◉</button></p>
          <p className="mt-2 text-[11px] text-[#667085]">{data.salaryAccount ? `*****${data.salaryAccount.accountNumber.slice(-4)} ${data.salaryAccount.accountName ?? ""}` : "Salary account not set up yet"}</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className={card}><p className="text-[12px] text-[#667085]">Split Allocation</p><p className="mt-3 text-[22px] font-semibold">{naira(data.totalAllocated.naira)}</p><p className="mt-1 text-[11px] text-[#667085]">{data.activeRuleCount ? `${data.activeRuleCount} active rules${data.allocationPercent != null ? ` · ${data.allocationPercent}% of salary received` : ""}` : "No rule set"}</p></div>
          <div className={card}><p className="text-[12px] text-[#667085]">Total in Wallets</p><p className="mt-3 text-[22px] font-semibold">{naira(data.totalInWallets.naira)}</p><p className="mt-1 text-[11px] text-[#667085]">{data.walletCount ? `${data.walletCount} wallets` : "No wallet created"}</p></div>
          <div className={card}><p className="text-[12px] text-[#667085]">Expected Next Split</p><p className="mt-3 text-[22px] font-semibold">{data.nextExpectedSalaryDate ? new Date(data.nextExpectedSalaryDate).toLocaleDateString("en-NG", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }) : "–"}</p><p className="mt-1 text-[11px] text-[#667085]">Estimate only. A split runs when salary is confirmed.</p></div>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[2fr_1fr]">
        <div className={panel}>
          <div className="flex flex-wrap justify-between gap-2 text-[13px]"><span>Salary Allocation &amp; Split Cash Flow</span><span className="text-[#667085]">Salary in vs. split out · last 9 months</span></div>
          <p className="mt-2 text-[22px] font-semibold">{naira(data.salaryReceived.naira)} <span className="text-[11px] font-normal text-[#667085]">received {`this month`}</span></p>
          <svg viewBox="0 0 600 200" className="mt-3 w-full" role="img" aria-label="Salary received and split out per month">
            <path d="M40 92H590" stroke="#98A2B3" strokeDasharray="4 4" />
            {data.chart.map((c, i) => { const x = 55 + i * 62, up = (Number(c.inflow.naira) / max) * 70, down = (Number(c.outflow.naira) / max) * 70;
              return (<g key={c.month}><rect x={x} y={92 - up} width="38" height={up} rx="3" fill="#33A6F6" opacity=".35" /><rect x={x} y={92} width="38" height={down} rx="3" fill="#1B1B1D" /><text x={x} y="192" fontSize="10" fill="#98A2B3">{label(c.month)}</text></g>); })}
          </svg>
        </div>
        <div className={panel}>
          <div className="flex justify-between text-[13px]"><span>Salary Partition</span><Link href="/split-rules" className="text-[#33A6F6]">See rules ›</Link></div>
          <div className="relative mx-auto mt-4 h-[170px] w-[170px]">
            <svg viewBox="0 0 120 120" className="-rotate-90"><circle cx="60" cy="60" r="50" fill="none" stroke="#E4E7EC" strokeWidth="7" /><circle cx="60" cy="60" r="50" fill="none" stroke="#33A6F6" strokeWidth="7" strokeLinecap="round" strokeDasharray={`${(remainingPct / 100) * 314} 314`} /></svg>
            <div className="absolute inset-0 grid place-content-center text-center"><p className="text-[10px] text-[#667085]">Salary Remaining</p><p className="text-lg font-semibold">{naira(data.partition.remaining.naira)}</p></div>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 text-[13px]"><div className="border-l-4 border-[#33A6F6] pl-2"><b>{naira(data.partition.wallets.naira)}</b><p className="text-[10px] text-[#667085]">Wallets</p></div><div className="border-l-4 border-[#111] pl-2"><b>{naira(data.partition.beneficiaries.naira)}</b><p className="text-[10px] text-[#667085]">Beneficiaries</p></div></div>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[2fr_1fr]">
        <div className={panel}>
          <div className="flex justify-between text-[13px]"><span>Recent Activity &amp; Splits</span><Link href="/transactions" className="text-[#33A6F6]">View Full Ledger ›</Link></div>
          {data.recent.length === 0 ? <div className="mt-4 rounded-xl border border-dashed p-10 text-center"><p className="font-medium">No activity yet</p><p className="text-[12px] text-[#667085]">Activities will be displayed here.</p></div> : (
            <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[480px] text-left text-[12px]"><thead className="text-[#667085]"><tr><th className="py-2 font-normal">Destination / Rule</th><th className="font-normal">Category</th><th className="font-normal">Date</th><th className="font-normal">Status</th><th className="text-right font-normal">Amount</th></tr></thead><tbody>
              {data.recent.map((r) => (<tr key={r.reference} className="border-t"><td className="py-3">{r.description}</td><td><span className="rounded bg-[#F2F4F7] px-2 py-0.5">{TYPE[r.type] ?? r.type}</span></td><td>{new Date(r.date).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" })}</td>
                <td><span className={`rounded-full px-2 py-0.5 text-[11px] ${r.status === "SUCCESS" ? "bg-green-50 text-green-700" : r.status === "PENDING" ? "bg-amber-50 text-amber-700" : "bg-red-50 text-red-600"}`}>{STATUS[r.status] ?? r.status}</span></td>
                <td className={`text-right ${Number(r.amount.kobo) >= 0 ? "text-green-600" : "text-[#33A6F6]"}`}>{Number(r.amount.kobo) >= 0 ? "+" : "-"}{naira(String(Math.abs(Number(r.amount.naira))))}</td></tr>))}</tbody></table></div>)}
        </div>
        <div className={panel}>
          <div className="flex justify-between text-[13px]"><span>Wallets</span><Link href="/destination" className="text-[#667085]">›</Link></div>
          {data.wallets.length === 0 ? <div className="py-10 text-center"><p className="font-medium">No wallet yet</p><p className="text-[12px] text-[#667085]">Create a wallet to start splitting.</p><Link href="/destination?create=wallet" className="mt-3 inline-block rounded-xl bg-[#33A6F6] px-4 py-2 text-[12px] font-medium text-white">Create Wallet</Link></div> : (
            <div className="mt-3 space-y-2 text-[13px]">{data.wallets.slice(0, 3).map((w, i) => (<Link key={w.id} href={`/destination/${w.id}`} className={`flex justify-between rounded-xl p-3 ${["bg-[#E9F8EE]", "bg-[#FDECE8]", "bg-[#F1EAFD]"][i % 3]}`}><span>{w.name}<br /><small className="text-[#667085]">{w.category}</small></span><b>{naira(w.balance.naira)}</b></Link>))}</div>)}
        </div>
      </div>
    </main>
  </>);
}
