"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { COUNTRIES } from "@/lib/countries";
import { PREF_KEYS, PREF_LABELS, type Prefs } from "@/lib/notification-prefs";
import { ErrorText, Field, Modal, api, inputCls, outlineBtn, primaryBtn } from "../ui";
import { naira, useDashboard } from "./AppShell";

interface Profile { accountRef: string; firstName: string; lastName: string; email: string; country: string | null; phone: string | null; createdAt: string; passwordChangedAt: string | null; expectedSalaryDay: number | null; notifications: Prefs }
const panel = "rounded-2xl border border-[#E9EDF2] bg-white p-5";
const tint = ["bg-[#E9F8EE]", "bg-[#FDECE8]", "bg-[#F1EAFD]"];
const SUPPORT = process.env.NEXT_PUBLIC_SUPPORT_EMAIL;

export default function SettingsView() {
  const { data, reload } = useDashboard();
  const [p, setP] = useState<Profile | null>(null);
  const load = useCallback(async () => { const r = await api("/api/profile"); if (r.ok) setP(r.data.profile); }, []);
  useEffect(() => { load(); }, [load]);
  if (!p) return <p className="p-10 text-center text-sm text-[#667085]">Loading…</p>;
  const acct = data?.salaryAccount;

  return (
    <main className="mx-auto max-w-[1240px] px-4 py-6 sm:px-6">
      <h1 className="text-[24px] font-medium">Profile &amp; Setting</h1>
      <p className="mt-1 text-[12px] text-[#667085]"><Link href="/dashboard" className="text-[#33A6F6]">Dashboard</Link> / Profile &amp; Setting</p>
      <div className="mt-5 grid gap-5 rounded-[20px] border border-[#E9EDF2] bg-white p-4 lg:grid-cols-[360px_1fr]">
        <aside className="space-y-4">
          <div className="rounded-2xl bg-gradient-to-b from-[#EAF5FE] to-white p-5">
            <div className="flex items-center gap-3"><span className="grid h-14 w-14 place-items-center rounded-full bg-[#33A6F6] text-xl font-medium text-white">{p.firstName[0]}</span><p className="text-[20px] font-medium">{p.firstName} {p.lastName}</p></div>
            <dl className="mt-4 space-y-2 text-[13px]"><div className="flex justify-between"><dt className="text-[#667085]">Account ID:</dt><dd>{p.accountRef} <button aria-label="Copy account ID" onClick={() => navigator.clipboard?.writeText(p.accountRef)}>⧉</button></dd></div><div className="flex justify-between"><dt className="text-[#667085]">Member since:</dt><dd>{new Date(p.createdAt).toLocaleDateString("en-NG", { month: "long", year: "numeric" })}</dd></div></dl>
          </div>
          <div className={panel}><p className="text-[14px] font-medium">Account Details</p>
            {acct ? (<><p className="mt-3 text-[11px] text-[#667085]">Account Number:</p><p className="text-[26px] font-semibold">{acct.accountNumber} <button aria-label="Copy account number" onClick={() => navigator.clipboard?.writeText(acct.accountNumber)} className="text-base">⧉</button></p><p className="mt-2 text-[11px] text-[#667085]">Account Name:</p><p className="text-[13px] font-medium">{acct.accountName}</p><p className="mt-2 text-[11px] text-[#667085]">Bank Name:</p><p className="text-[13px] font-medium">{acct.bankName}</p></>)
              : <p className="mt-3 rounded-lg bg-[#F3FAFF] p-3 text-[12px]">Your salary account appears here once your identity is verified.</p>}</div>
          <div className={panel}><p className="text-[14px] font-medium">Wallets</p>
            {data && data.wallets.length ? <div className="mt-3 space-y-2 text-[13px]">{data.wallets.map((w, i) => <Link key={w.id} href={`/destination/${w.id}`} className={`flex justify-between rounded-xl p-3 ${tint[i % 3]}`}><span>{w.name}<br /><small className="text-[#667085]">{w.category}</small></span><b>{naira(w.balance.naira)}</b></Link>)}</div> : <p className="mt-3 text-[12px] text-[#667085]">No wallets yet.</p>}</div>
          {SUPPORT && <div className={panel}><p className="text-[14px] font-medium">Here to help</p><p className="mt-2 text-[12px] text-[#667085]">Questions about your account?</p><a href={`mailto:${SUPPORT}`} className="mt-2 inline-block text-[13px] text-[#33A6F6]">Contact support →</a></div>}
        </aside>

        <div className="space-y-5">
          <PersonalDetails p={p} onSaved={async () => { await load(); reload(); }} />
          <SalaryDay p={p} onSaved={async () => { await load(); reload(); }} />
          <Notifications prefs={p.notifications} onSaved={load} />
          <Security p={p} />
        </div>
      </div>
    </main>
  );
}

function PersonalDetails({ p, onSaved }: { p: Profile; onSaved: () => Promise<void> }) {
  const c = COUNTRIES.find((x) => x.iso === p.country);
  const [first, setFirst] = useState(p.firstName); const [last, setLast] = useState(p.lastName); const [phone, setPhone] = useState(p.phone ? p.phone.replace(c?.dial ?? "", "") : "");
  const [pw, setPw] = useState(""); const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null); const [busy, setBusy] = useState(false);
  const phoneChanged = !!phone.trim() && (p.phone ?? "") !== phone.replace(/\s/g, "") && !(p.phone ?? "").endsWith(phone.replace(/^0/, "").replace(/\s/g, ""));
  async function save() {
    setBusy(true); setMsg(null);
    const r = await api("/api/profile", { method: "PATCH", body: { firstName: first, lastName: last, ...(phone.trim() ? { phone } : {}), ...(pw ? { currentPassword: pw } : {}) } });
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, t: r.data.error ?? "Could not save your changes." });
    setPw(""); setMsg({ ok: true, t: "Saved." }); await onSaved();
  }
  return (
    <section className={panel}><h2 className="text-[15px] font-medium">Personal details</h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <Field label="First name" htmlFor="p-f"><input id="p-f" value={first} onChange={(e) => setFirst(e.target.value)} className={inputCls} /></Field>
        <Field label="Last name" htmlFor="p-l"><input id="p-l" value={last} onChange={(e) => setLast(e.target.value)} className={inputCls} /></Field>
        <Field label="Email address" htmlFor="p-e"><input id="p-e" value={p.email} disabled className={inputCls} /></Field>
        <Field label="Phone Number" htmlFor="p-p"><div className="flex gap-2"><span className="grid h-12 w-16 shrink-0 place-items-center rounded-xl border border-[#D0D5DD] bg-[#F9FAFB] text-[14px]">{c?.dial ?? "+"}</span><input id="p-p" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} disabled={!p.country} placeholder={p.country ? "803 456 7890" : "Add it in verification"} className={inputCls} /></div></Field>
      </div>
      {phoneChanged && <div className="mt-4 max-w-sm"><Field label="Confirm with your password to change your phone number" htmlFor="p-pw"><input id="p-pw" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} className={inputCls} /></Field></div>}
      {msg && <div className="mt-3">{msg.ok ? <p role="status" className="text-[13px] text-green-700">{msg.t}</p> : <ErrorText>{msg.t}</ErrorText>}</div>}
      <button disabled={busy} onClick={save} className={`${primaryBtn} mt-4 !h-10 !text-[13px]`}>{busy ? "Saving…" : "Save changes"}</button>
    </section>
  );
}

function SalaryDay({ p, onSaved }: { p: Profile; onSaved: () => Promise<void> }) {
  const [day, setDay] = useState(String(p.expectedSalaryDay ?? 25)); const [msg, setMsg] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  async function save() { setBusy(true); const r = await api("/api/profile/salary-date", { method: "PUT", body: { day: Number(day) } }); setBusy(false); setMsg(r.ok ? "Saved." : r.data.error ?? "Could not save."); if (r.ok) await onSaved(); }
  return (
    <section className={panel}><h2 className="text-[15px] font-medium">Salary Income Source</h2>
      <div className="mt-4 max-w-sm"><Field label="Expected Payday Day of Month" htmlFor="s-d"><select id="s-d" value={day} onChange={(e) => setDay(e.target.value)} className={inputCls}>{Array.from({ length: 31 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</select></Field></div>
      <p className="mt-2 text-[12px] text-[#667085]">An estimate only. Splits run when your salary actually arrives. In shorter months the last day is used.{p.expectedSalaryDay ? "" : " Not set yet."}</p>
      <div className="mt-3 flex items-center gap-3"><button disabled={busy} onClick={save} className={`${outlineBtn} !h-10 !text-[13px]`}>Save date</button>{msg && <span role="status" className="text-[12px] text-[#667085]">{msg}</span>}</div>
    </section>
  );
}

function Notifications({ prefs, onSaved }: { prefs: Prefs; onSaved: () => Promise<void> }) {
  const [v, setV] = useState(prefs); const [err, setErr] = useState<string | null>(null);
  async function flip(k: keyof Prefs) {
    const next = { ...v, [k]: !v[k] }; setV(next); setErr(null);
    const r = await api("/api/profile/notifications", { method: "PUT", body: next });
    if (!r.ok) { setV(v); setErr("Could not save that choice."); } else await onSaved();
  }
  return (
    <section className={panel}><h2 className="text-[15px] font-medium">Notifications</h2>
      <div className="mt-3 inline-block rounded-lg bg-[#F2F4F7] p-1 text-[12px]"><span className="rounded-md bg-white px-3 py-1 font-medium text-[#33A6F6] shadow-sm">Email Notifications</span></div>
      <ul className="mt-3 divide-y">{PREF_KEYS.map((k) => (<li key={k} className="flex items-center justify-between gap-4 py-3"><span className="text-[13px]">{PREF_LABELS[k].title}<br /><small className="text-[#667085]">{PREF_LABELS[k].hint}</small></span>
        <button role="switch" aria-checked={v[k]} aria-label={PREF_LABELS[k].title} onClick={() => flip(k)} className={`relative h-6 w-11 shrink-0 rounded-full transition ${v[k] ? "bg-[#33A6F6]" : "bg-[#D0D5DD]"}`}><span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${v[k] ? "left-[22px]" : "left-0.5"}`} /></button></li>))}</ul>
      <p className="mt-2 text-[12px] text-[#667085]">Security, verification and account notices are always sent. Push and SMS aren&rsquo;t available yet.</p>
      {err && <div className="mt-2"><ErrorText>{err}</ErrorText></div>}
    </section>
  );
}

function Security({ p }: { p: Profile }) {
  const [open, setOpen] = useState(false);
  return (
    <section className={panel}><h2 className="text-[15px] font-medium">Security</h2>
      <div className="mt-3 flex items-center justify-between rounded-xl border border-[#E9EDF2] p-4"><p className="text-[13px]">Password<br /><small className="text-[#667085]">{p.passwordChangedAt ? `Last updated ${new Date(p.passwordChangedAt).toLocaleDateString("en-NG", { dateStyle: "medium" })}` : "Never changed"}</small></p><button onClick={() => setOpen(true)} className={`${outlineBtn} !h-9 !text-[12px] !text-[#33A6F6]`}>Change password</button></div>
      {open && <PasswordModal onClose={() => setOpen(false)} />}
    </section>
  );
}

function PasswordModal({ onClose }: { onClose: () => void }) {
  const [f, setF] = useState({ currentPassword: "", newPassword: "", confirmPassword: "" }); const [err, setErr] = useState<string | null>(null); const [done, setDone] = useState(false); const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  async function save() {
    setBusy(true); setErr(null);
    const r = await api("/api/profile/password", { method: "POST", body: f });
    setBusy(false);
    if (!r.ok) return setErr(Array.isArray(r.data.requirements) ? `${r.data.error} Needs: ${r.data.requirements.join(", ").toLowerCase()}.` : r.data.error ?? "Could not change the password.");
    setDone(true);
  }
  return (
    <Modal title="Change password" onClose={onClose}>
      {done ? (<div className="space-y-4 text-center"><p className="text-[14px]">Your password was updated. Other devices have been signed out.</p><button onClick={onClose} className={`${primaryBtn} w-full`}>Close</button></div>) : (
        <div className="space-y-4">
          <Field label="Current Password" htmlFor="pw-c"><input id="pw-c" type="password" autoComplete="current-password" value={f.currentPassword} onChange={set("currentPassword")} placeholder="Enter current password" className={inputCls} autoFocus /></Field>
          <Field label="New Password" htmlFor="pw-n"><input id="pw-n" type="password" autoComplete="new-password" value={f.newPassword} onChange={set("newPassword")} placeholder="Enter new password" className={inputCls} /></Field>
          <Field label="Confirm New Password" htmlFor="pw-m"><input id="pw-m" type="password" autoComplete="new-password" value={f.confirmPassword} onChange={set("confirmPassword")} placeholder="Re-enter new password" className={inputCls} /></Field>
          <p className="text-[12px] text-[#667085]">At least 8 characters, with an uppercase letter, a lowercase letter and a number.</p>
          {err && <ErrorText>{err}</ErrorText>}
          <button disabled={busy} onClick={save} className={`${primaryBtn} w-full`}>{busy ? "Updating…" : "Update password"}</button></div>)}
    </Modal>
  );
}
