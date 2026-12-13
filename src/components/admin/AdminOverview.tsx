"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "../ui";
import { naira, useAdmin } from "./AdminShell";

interface Overview { totalUsers: number; verifiedUsers: number; unverifiedUsers: number; pendingReview: number; verificationRate: number; totalSalaryPaid: { naira: string }; employeesPaid: number; testPayInsTotal: { naira: string };
  recentUsers: { id: string; name: string; email: string; joined: string; verified: boolean; kycStatus: string }[];
  recentPayments: { id: string; userId: string; name: string; email: string; reference: string; isTest: boolean; amount: { naira: string }; date: string }[] }
const card = "rounded-2xl border border-[#E6EEF6] bg-gradient-to-b from-[#EAF5FE] to-white p-4";
const panel = "rounded-[20px] border border-[#E9EDF2] bg-white p-5";
const day = (d: string) => new Date(d).toLocaleDateString("en-NG", { month: "short", day: "numeric", year: "numeric" });

export default function AdminOverview() {
  const admin = useAdmin();
  const [o, setO] = useState<Overview | null>(null); const [error, setError] = useState(false);
  useEffect(() => { api("/api/admin/overview").then((r) => (r.ok ? setO(r.data) : setError(true))); }, []);
  const hour = new Date().getHours(), hello = hour < 12 ? "Good Morning" : hour < 17 ? "Good Afternoon" : "Good Evening";
  return (
    <main className="mx-auto max-w-[1240px] px-4 py-6 sm:px-6">
      <h1 className="text-[28px] font-medium" style={{ fontFamily: "Arial,Helvetica,sans-serif" }}>{hello}, {admin?.firstName}!</h1>
      <p className="mt-1 text-[12px] text-[#667085]">{new Date().toLocaleDateString("en-NG", { weekday: "long", year: "numeric", month: "long", day: "numeric" })}</p>
      {error && <p className="mt-6 rounded-lg bg-red-50 p-3 text-sm text-red-700">Couldn&rsquo;t load the overview. Please refresh.</p>}
      {!o && !error && <p className="py-12 text-center text-sm text-[#667085]">Loading…</p>}
      {o && (<>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className={card}><p className="text-[12px] text-[#667085]">Total Users</p><p className="mt-4 text-[28px] font-semibold">{o.totalUsers}</p><p className="flex justify-between text-[11px] text-[#667085]"><span>Registered users</span><Link href="/admin/users" className="text-[#33A6F6]">Browse/view all</Link></p></div>
          <div className={card}><p className="text-[12px] text-[#667085]">Verified Users</p><p className="mt-4 text-[28px] font-semibold">{o.verifiedUsers}</p><p className="text-[11px] text-[#667085]">{o.verificationRate}% verification rate</p></div>
          <div className={card}><p className="text-[12px] text-[#667085]">Unverified Users</p><p className="mt-4 text-[28px] font-semibold">{o.unverifiedUsers}</p><p className="text-[11px] text-[#667085]">{o.pendingReview} pending compliance review</p></div>
          <div className={card}><p className="text-[12px] text-[#667085]">Total Salary Paid</p><p className="mt-4 text-[28px] font-semibold">{naira(o.totalSalaryPaid.naira)}</p><p className="text-[11px] text-[#667085]">confirmed, to {o.employeesPaid} employee{o.employeesPaid === 1 ? "" : "s"}{Number(o.testPayInsTotal.naira) > 0 ? ` · plus ${naira(o.testPayInsTotal.naira)} in test pay-ins` : ""}</p></div>
        </div>
        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          <div className={panel}><div className="flex justify-between text-[14px]"><span>Recent Users</span><Link href="/admin/users" className="text-[12px] text-[#33A6F6]">View Full List ›</Link></div>
            {o.recentUsers.length === 0 ? <p className="py-10 text-center text-[13px] text-[#667085]">No users yet.</p> : <table className="mt-3 w-full text-left text-[13px]"><thead className="text-[12px] text-[#667085]"><tr><th className="py-2 font-normal">Employee</th><th className="font-normal">Joined</th><th className="font-normal">Verification</th><th className="text-right font-normal">Action</th></tr></thead><tbody>
              {o.recentUsers.map((u) => <tr key={u.id} className="border-t"><td className="py-3">{u.name}<br /><small className="text-[#667085]">{u.email}</small></td><td>{day(u.joined)}</td><td>{u.verified ? "Verified" : u.kycStatus === "PENDING_REVIEW" ? "In review" : "Unverified"}</td><td className="text-right"><Link href={`/admin/users/${u.id}`} aria-label={`View ${u.name}`} className="text-[#667085]">👁</Link></td></tr>)}</tbody></table>}</div>
          <div className={panel}><div className="flex justify-between text-[14px]"><span>Recent Salary Payments</span></div>
            {o.recentPayments.length === 0 ? <p className="py-10 text-center text-[13px] text-[#667085]">No salary payments yet.</p> : <table className="mt-3 w-full text-left text-[13px]"><thead className="text-[12px] text-[#667085]"><tr><th className="py-2 font-normal">Employee</th><th className="font-normal">Pay ID</th><th className="font-normal">Status</th><th className="text-right font-normal">Amount</th></tr></thead><tbody>
              {o.recentPayments.map((p) => <tr key={p.id} className="border-t"><td className="py-3">{p.name}<br /><small className="text-[#667085]">{p.email}</small></td><td className="text-[12px]">{p.reference.slice(0, 14)}{p.isTest && <span className="ml-1 rounded bg-amber-50 px-1 text-[10px] text-amber-700">TEST</span>}</td><td><span className="rounded-full bg-green-50 px-2 py-0.5 text-[11px] text-green-700">Completed</span></td><td className="text-right text-[#33A6F6]">{naira(p.amount.naira)}</td></tr>)}</tbody></table>}</div>
        </div>
      </>)}
    </main>
  );
}
