"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ErrorText, Field, api, inputCls, outlineBtn, primaryBtn } from "../ui";
import { useAdmin } from "./AdminShell";
import Link from "next/link";

const panel = "rounded-2xl border border-[#E9EDF2] bg-white p-5";

export default function AdminSettings() {
  const router = useRouter(); const admin = useAdmin();
  const [p, setP] = useState<any>(null);
  const load = () => api("/api/profile").then((r) => r.ok && setP(r.data.profile));
  useEffect(() => { load(); }, []);
  async function signOut() { await api("/api/auth/logout", { method: "POST" }); router.replace("/admin/login"); }
  if (!p) return <p className="p-10 text-center text-sm text-[#667085]">Loading…</p>;

  return (
    <main className="mx-auto max-w-[1240px] px-4 py-6 sm:px-6">
      <h1 className="text-[24px] font-medium">Setting</h1>
      <p className="mt-1 text-[12px] text-[#667085]"><Link href="/admin" className="text-[#33A6F6]">Dashboard</Link> / Setting</p>
      <div className="mt-5 grid gap-5 rounded-[20px] border border-[#E9EDF2] bg-white p-4 lg:grid-cols-[340px_1fr]">
        <aside className="h-fit rounded-2xl bg-gradient-to-b from-[#EAF5FE] to-white p-5">
          <div className="flex items-center gap-3"><span className="grid h-14 w-14 place-items-center rounded-full bg-[#33A6F6] text-xl text-white">{p.firstName[0]}</span><div><p className="text-[20px] font-medium">{p.firstName} {p.lastName}</p><p className="text-[12px] text-[#667085]">Administrator</p></div></div>
          <dl className="mt-4 space-y-2 text-[13px]"><div className="flex justify-between gap-3"><dt className="text-[#667085]">Account ID:</dt><dd className="break-all text-right">{p.email}</dd></div><div className="flex justify-between"><dt className="text-[#667085]">Created:</dt><dd>{new Date(p.createdAt).toISOString().slice(0, 10)}</dd></div></dl>
          <button onClick={signOut} className={`${outlineBtn} mt-4 w-full !border-[#33A6F6] !text-[#33A6F6]`}>Sign Out</button>
        </aside>
        <div className="space-y-5"><Details p={p} onSaved={load} /><Password p={p} onSaved={load} /></div>
      </div>
    </main>
  );
}

function Details({ p, onSaved }: { p: any; onSaved: () => void }) {
  const [first, setFirst] = useState(p.firstName), [last, setLast] = useState(p.lastName), [phone, setPhone] = useState(p.phone ?? ""), [pw, setPw] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null), [busy, setBusy] = useState(false);
  const phoneChanged = phone.replace(/[\s\-()]/g, "") !== (p.phone ?? "");
  async function save() {
    setBusy(true); setMsg(null);
    const r = await api("/api/profile", { method: "PATCH", body: { firstName: first, lastName: last, ...(phone.trim() ? { phone } : {}), ...(pw ? { currentPassword: pw } : {}) } });
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, t: r.data.error ?? "Could not save." });
    setPw(""); setMsg({ ok: true, t: "Saved." }); onSaved();
  }
  return (
    <section className={panel}><h2 className="text-[15px] font-medium">Personal details</h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <Field label="First name" htmlFor="ad-f"><input id="ad-f" value={first} onChange={(e) => setFirst(e.target.value)} className={inputCls} /></Field>
        <Field label="Last name" htmlFor="ad-l"><input id="ad-l" value={last} onChange={(e) => setLast(e.target.value)} className={inputCls} /></Field>
        <Field label="Email address" htmlFor="ad-e"><input id="ad-e" value={p.email} disabled className={inputCls} /></Field>
        <Field label="Phone Number (with country code)" htmlFor="ad-p"><input id="ad-p" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+2348012345678" className={inputCls} /></Field>
      </div>
      {phoneChanged && phone.trim() && <div className="mt-4 max-w-sm"><Field label="Confirm with your password to change your phone number" htmlFor="ad-pw"><input id="ad-pw" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} className={inputCls} /></Field></div>}
      {msg && <div className="mt-3">{msg.ok ? <p role="status" className="text-[13px] text-green-700">{msg.t}</p> : <ErrorText>{msg.t}</ErrorText>}</div>}
      <button disabled={busy} onClick={save} className={`${primaryBtn} mt-4 !h-10 !text-[13px]`}>{busy ? "Saving…" : "Save changes"}</button>
    </section>
  );
}

function Password({ p, onSaved }: { p: any; onSaved: () => void }) {
  const [f, setF] = useState({ currentPassword: "", newPassword: "", confirmPassword: "" }), [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null), [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  async function save() {
    setBusy(true); setMsg(null);
    const r = await api("/api/profile/password", { method: "POST", body: f });
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, t: Array.isArray(r.data.requirements) ? `${r.data.error} Needs: ${r.data.requirements.join(", ").toLowerCase()}.` : r.data.error ?? "Could not change the password." });
    setF({ currentPassword: "", newPassword: "", confirmPassword: "" }); setMsg({ ok: true, t: r.data.message }); onSaved();
  }
  return (
    <section className={panel}><h2 className="text-[15px] font-medium">Security</h2>
      <p className="mt-3 text-[14px]">Password</p><p className="text-[12px] text-[#667085]">{p.passwordChangedAt ? `Last updated ${new Date(p.passwordChangedAt).toLocaleDateString("en-NG", { dateStyle: "medium" })}` : "Never changed"}</p>
      <div className="mt-4 space-y-4"><Field label="Current Password" htmlFor="ap-c"><input id="ap-c" type="password" autoComplete="current-password" value={f.currentPassword} onChange={set("currentPassword")} placeholder="Enter current password" className={inputCls} /></Field>
        <div className="grid gap-4 sm:grid-cols-2"><Field label="New Password" htmlFor="ap-n"><input id="ap-n" type="password" autoComplete="new-password" value={f.newPassword} onChange={set("newPassword")} placeholder="Enter new password" className={inputCls} /></Field><Field label="Confirm New Password" htmlFor="ap-m"><input id="ap-m" type="password" autoComplete="new-password" value={f.confirmPassword} onChange={set("confirmPassword")} placeholder="Re-enter new password" className={inputCls} /></Field></div></div>
      <p className="mt-2 text-[12px] text-[#667085]">At least 8 characters, with an uppercase letter, a lowercase letter and a number.</p>
      {msg && <div className="mt-3">{msg.ok ? <p role="status" className="text-[13px] text-green-700">{msg.t}</p> : <ErrorText>{msg.t}</ErrorText>}</div>}
      <button disabled={busy} onClick={save} className={`${outlineBtn} mt-4 !h-10 !text-[13px] !text-[#33A6F6]`}>{busy ? "Updating…" : "Change password"}</button>
    </section>
  );
}
