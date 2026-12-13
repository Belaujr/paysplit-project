"use client";
import Link from "next/link";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { LogoMark } from "../Logo";
import { ErrorText, api, inputCls, primaryBtn } from "../ui";

function Frame({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-white font-[family-name:var(--font-inter)]">
      <header className="border-b border-[#EAECF0] px-6 py-4"><span className="flex items-center gap-2 text-[15px] font-medium"><LogoMark className="h-6 w-6 text-[#33A6F6]" />Paysplit</span></header>
      <main className="grid flex-1 place-items-center px-4 py-10"><div className="w-full max-w-[420px] space-y-4"><div className="text-center"><h1 className="text-[22px] font-medium">{title}</h1><p className="mt-1 text-[13px] text-[#667085]">{subtitle}</p></div>{children}</div></main>
    </div>
  );
}
const Label = ({ id, t }: { id: string; t: string }) => <label htmlFor={id} className="mb-1.5 block text-[13px] font-medium text-[#344054]">{t}</label>;

export function ForgotPassword({ admin = false }: { admin?: boolean }) {
  const [demoLink, setDemoLink] = useState<string | null>(null);
  const [email, setEmail] = useState(""); const [error, setError] = useState<string | null>(null); const [sent, setSent] = useState(false); const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault(); setError(null); setBusy(true);
    const r = await api("/api/auth/forgot-password", { method: "POST", body: { email: email.trim() } });
    setBusy(false);
    if (r.ok) { setDemoLink(r.data.demoLink ?? null); setSent(true); } else setError(r.data.error ?? "Something went wrong. Please try again.");
  }
  const back = admin ? "/admin/login" : "/?auth=login";
  return (
    <Frame title="Forgot your password?" subtitle="Enter your email and we'll send you a link to choose a new one.">
      {sent ? (<div className="space-y-4 text-center"><p role="status" className="rounded-lg bg-sky-50 p-3 text-[13px] text-sky-800">If an account exists for that email, a reset link is on its way. It expires in 30 minutes.</p>{demoLink && <p role="status" className="rounded-lg bg-amber-50 p-3 text-[13px] text-amber-900">Demo mode: <a href={demoLink} className="underline">open your reset link</a></p>}<Link href={back} className="text-[13px] text-[#33A6F6]">Back to sign in</Link></div>) : (
        <form onSubmit={submit} noValidate className="space-y-4">
          <div><Label id="fp-e" t="Email" /><input id="fp-e" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Enter your email" className={inputCls} autoFocus /></div>
          {error && <ErrorText>{error}</ErrorText>}
          <button type="submit" disabled={busy || !email.trim()} className={`${primaryBtn} w-full !h-14`}>{busy ? "Sending…" : "Send reset link"}</button>
          <p className="text-center"><Link href={back} className="text-[13px] text-[#33A6F6]">Back to sign in</Link></p>
        </form>)}
    </Frame>
  );
}

export function ResetPassword() {
  const [token, setToken] = useState<string | null | undefined>(undefined);
  const [pw, setPw] = useState(""); const [pw2, setPw2] = useState(""); const [error, setError] = useState<string | null>(null); const [done, setDone] = useState<{ isAdmin: boolean } | null>(null); const [busy, setBusy] = useState(false);
  useEffect(() => { setToken(new URLSearchParams(window.location.search).get("token")); }, []);
  async function submit(e: FormEvent) {
    e.preventDefault(); setError(null); setBusy(true);
    const r = await api("/api/auth/reset-password", { method: "POST", body: { token, newPassword: pw, confirmPassword: pw2 } });
    setBusy(false);
    if (r.ok) return setDone({ isAdmin: r.data.isAdmin });
    setError(Array.isArray(r.data.requirements) ? `${r.data.error} Needs: ${r.data.requirements.join(", ").toLowerCase()}.` : r.data.error ?? "Could not reset your password.");
  }
  if (token === undefined) return null;
  return (
    <Frame title="Choose a new password" subtitle="Use at least 8 characters, with an uppercase letter, a lowercase letter and a number.">
      {!token ? <ErrorText>This reset link isn&rsquo;t valid. <Link href="/forgot-password" className="underline">Request a new one</Link>.</ErrorText>
        : done ? (<div className="space-y-4 text-center"><p role="status" className="rounded-lg bg-green-50 p-3 text-[13px] text-green-800">Your password was updated and all devices were signed out.</p><Link href={done.isAdmin ? "/admin/login" : "/?auth=login"} className={`${primaryBtn} grid place-items-center`}>Sign in</Link></div>)
        : (<form onSubmit={submit} noValidate className="space-y-4">
          <div><Label id="rp-n" t="New password" /><input id="rp-n" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} className={inputCls} autoFocus /></div>
          <div><Label id="rp-c" t="Confirm new password" /><input id="rp-c" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} className={inputCls} /></div>
          {error && <ErrorText>{error} {error.includes("expired") && <Link href="/forgot-password" className="underline">Request a new link</Link>}</ErrorText>}
          <button type="submit" disabled={busy || !pw || !pw2} className={`${primaryBtn} w-full !h-14`}>{busy ? "Saving…" : "Update password"}</button></form>)}
    </Frame>
  );
}
