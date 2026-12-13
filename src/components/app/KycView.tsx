"use client";
import Dojah from "dojah-kyc-sdk-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { COUNTRIES } from "@/lib/countries";
import { ErrorText, Field, Modal, api, inputCls, outlineBtn, primaryBtn } from "../ui";
import { useDashboard } from "./AppShell";

interface Profile { demo?: boolean; firstName: string; country: string | null; phone: string | null; kycStatus: string }
interface Session { referenceId: string; appId: string; publicKey: string; widgetId: string; userData: { first_name: string; last_name: string } }
const FINAL = ["APPROVED", "PENDING_REVIEW", "ACTION_REQUIRED", "REJECTED"];

export default function KycView() {
  const router = useRouter();
  const { reload } = useDashboard();
  const [p, setP] = useState<Profile | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [waiting, setWaiting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [country, setCountry] = useState("NG"); const [phone, setPhone] = useState(""); const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => { const r = await api("/api/profile"); if (r.ok) { setP(r.data.profile); if (r.data.profile.country) setCountry(r.data.profile.country); } }, []);
  useEffect(() => { refresh(); }, [refresh]);
  // After the widget closes we wait for OUR server to hear the result from Dojah. The browser's "success" is not proof.
  useEffect(() => { if (!waiting) return; const t = setInterval(refresh, 3000); return () => clearInterval(t); }, [waiting, refresh]);
  useEffect(() => {
    if (!p || !FINAL.includes(p.kycStatus)) return;
    setWaiting(false);
    if (p.kycStatus === "APPROVED") api("/api/kyc/status").then(reload); // also creates the salary account if it wasn't created yet
  }, [p?.kycStatus]); // eslint-disable-line react-hooks/exhaustive-deps

  async function saveBasics() {
    setBusy(true); setError(null);
    const r = await api("/api/profile/basics", { method: "PUT", body: { country, phone } });
    setBusy(false);
    if (!r.ok) return setError(r.data.error ?? "Could not save your details.");
    await refresh();
  }
  async function start() {
    setBusy(true); setError(null);
    const r = await api("/api/kyc/session", { method: "POST" });
    setBusy(false);
    if (!r.ok) return setError(r.data.error ?? "Could not start verification.");
    setSession(r.data);
  }

  async function demoApprove() {
    setBusy(true); setError(null);
    const r = await api("/api/kyc/demo-approve", { method: "POST" });
    setBusy(false);
    if (!r.ok) return setError(r.data.error ?? "Could not approve in demo mode.");
    await refresh();
  }

  if (!p) return <p className="p-10 text-center text-sm text-[#667085]">Loading…</p>;
  const basicsDone = !!(p.country && p.phone);
  const approved = p.kycStatus === "APPROVED";
  const c = COUNTRIES.find((x) => x.iso === country);
  const steps = [
    { t: "Profile Basics", done: basicsDone, active: !basicsDone },
    { t: "Identity Verification", done: approved || p.kycStatus === "PENDING_REVIEW", active: basicsDone && !approved && p.kycStatus !== "PENDING_REVIEW" },
    { t: "Biometrics Liveness", done: approved, active: false },
  ];

  return (
    <main className="mx-auto max-w-[1240px] px-4 py-6 sm:px-6">
      <h1 className="text-[24px] font-medium">Complete KYC</h1>
      <p className="mt-1 text-[12px] text-[#667085]"><Link href="/dashboard" className="text-[#33A6F6]">Dashboard</Link> / Onboarding</p>

      <div className="mt-5 grid gap-5 rounded-[20px] border border-[#E9EDF2] bg-white p-4 lg:grid-cols-[320px_1fr]">
        <aside className="rounded-2xl bg-gradient-to-b from-[#EAF5FE] to-white p-6">
          <ol className="mt-6 space-y-5">
            {steps.map((s, i) => (
              <li key={s.t} className="flex items-center gap-3 text-[14px]"><span className={`grid h-7 w-7 place-items-center rounded-full border text-[12px] ${s.done ? "border-[#111] bg-[#111] text-white" : s.active ? "border-[#33A6F6] text-[#33A6F6]" : "border-[#D0D5DD] text-[#98A2B3]"}`}>{s.done ? "✓" : i + 1}</span><span className={s.active ? "font-medium text-[#33A6F6]" : s.done ? "" : "text-[#98A2B3]"}>{s.t}</span></li>))}
          </ol>
          <p className="mt-10 text-[12px] text-[#667085]">We&rsquo;ll use this number for verification and messages about your account.</p>
        </aside>

        <section className="min-h-[420px] rounded-2xl border border-[#E9EDF2] p-6">
          <div className="flex justify-end text-[12px]"><Link href="/dashboard" className="text-[#33A6F6]">Skip for now ›</Link></div>
          {error && <div className="mt-2"><ErrorText>{error}</ErrorText></div>}

          {!basicsDone && (<div className="mx-auto mt-4 max-w-[480px] space-y-4">
            <div><h2 className="text-[20px] font-medium">Profile Basics</h2><p className="text-[13px] text-[#667085]">Select your operating region and phone number.</p></div>
            <Field label="Country" htmlFor="k-c"><select id="k-c" value={country} onChange={(e) => setCountry(e.target.value)} className={inputCls}>{COUNTRIES.map((x) => <option key={x.iso} value={x.iso}>{x.name}</option>)}</select></Field>
            <Field label="Mobile Phone Number" htmlFor="k-p"><div className="flex gap-2"><span className="grid h-12 w-20 shrink-0 place-items-center rounded-xl border border-[#D0D5DD] bg-[#F9FAFB] text-[14px]">{c?.dial}</span><input id="k-p" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="803 456 7890" className={inputCls} autoFocus /></div></Field>
            <button disabled={busy || !phone.trim()} onClick={saveBasics} className={`${primaryBtn} w-full`}>{busy ? "Saving…" : "Continue"}</button></div>)}

          {basicsDone && !approved && p.kycStatus !== "PENDING_REVIEW" && p.kycStatus !== "REJECTED" && (<div className="mx-auto mt-4 max-w-[480px] space-y-4">
            <div><h2 className="text-[20px] font-medium">Identity &amp; Biometric Verification</h2><p className="text-[13px] text-[#667085]">{p.country === "NG" ? "Verify with your BVN or NIN, then take a quick selfie so we know it's you." : "Verify with your identity document, then take a quick selfie."}</p></div>
            {p.kycStatus === "ACTION_REQUIRED" && <ErrorText>Your last attempt didn&rsquo;t complete. You can try again.</ErrorText>}
            <ul className="space-y-2 rounded-xl bg-[#F9FAFB] p-4 text-[13px] text-[#344054]"><li>• Have your {p.country === "NG" ? "BVN or NIN" : "ID document"} ready</li><li>• Find good lighting for the selfie</li><li>• Allow camera access when asked</li></ul>
            <button disabled={busy || waiting} onClick={start} className={`${primaryBtn} w-full`}>{waiting ? "Checking your result…" : busy ? "Starting…" : p.kycStatus === "ACTION_REQUIRED" ? "Try again" : "Start verification"}</button>
            {p.demo && <button disabled={busy} onClick={demoApprove} className={`${outlineBtn} w-full`}>Skip verification (demo mode)</button>}
            <p className="text-center text-[12px] text-[#667085]">Your ID details are sent securely to our verification partner. We never see or store your full BVN or NIN.</p></div>)}

          {p.kycStatus === "PENDING_REVIEW" && <div className="mx-auto mt-10 max-w-[420px] text-center"><h2 className="text-[20px] font-medium">Verification under review</h2><p className="mt-2 text-[13px] text-[#667085]">We&rsquo;re reviewing your details. This can take a little while. You can keep setting up your wallets and rules, but money can&rsquo;t move until you&rsquo;re approved.</p><Link href="/setup" className={`${primaryBtn} mt-5 inline-grid place-items-center`}>Continue to Setup Checklist</Link></div>}
          {p.kycStatus === "REJECTED" && <div className="mx-auto mt-10 max-w-[420px] text-center"><h2 className="text-[20px] font-medium">We couldn&rsquo;t verify your identity</h2><p className="mt-2 text-[13px] text-[#667085]">Please contact support so we can help you.</p></div>}
        </section>
      </div>

      {session && (
        <Dojah
          response={(type: string) => { if (type === "success") { setSession(null); setWaiting(true); } if (type === "close") setSession(null); }}
          appID={session.appId} publicKey={session.publicKey} type="custom" config={{ widget_id: session.widgetId }}
          userData={session.userData} govData={{ bvn: "", nin: "" }} metadata={{ source: "paysplit" }} referenceId={session.referenceId}
        />
      )}
      {approved && <Modal title="Identity Approved" onClose={() => router.push("/dashboard")}><div className="space-y-4 text-center"><div className="mx-auto grid h-20 w-20 place-items-center rounded-full text-3xl text-white" style={{ background: "linear-gradient(180deg,#05121B,#309AE6)" }}>✓</div><p className="text-[13px] text-[#667085]">Your identity and liveness check have been authenticated. Your salary account is being set up.</p><button onClick={() => router.push("/setup")} className={`${primaryBtn} w-full`}>Continue to Setup Checklist</button><button onClick={() => router.push("/dashboard")} className={`${outlineBtn} w-full`}>Go to Dashboard</button></div></Modal>}
    </main>
  );
}
