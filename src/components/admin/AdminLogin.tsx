"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { LogoMark } from "../Logo";
import { ErrorText, api, inputCls, primaryBtn } from "../ui";

export default function AdminLogin() {
  const router = useRouter();
  const [email, setEmail] = useState(""); const [pw, setPw] = useState(""); const [show, setShow] = useState(false); const [remember, setRemember] = useState(false);
  const [error, setError] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault(); setError(null);
    if (!email.trim() || !pw) return setError("Enter your email and password.");
    setBusy(true);
    const r = await api("/api/admin/login", { method: "POST", body: { email: email.trim(), password: pw, remember } });
    if (r.ok) return router.replace("/admin");
    setBusy(false); setError(r.data.error ?? "Could not sign in. Please try again.");
  }
  return (
    <div className="flex min-h-screen flex-col bg-white font-[family-name:var(--font-inter)]">
      <header className="border-b border-[#EAECF0] px-6 py-4"><span className="flex items-center gap-2 text-[15px] font-medium"><LogoMark className="h-6 w-6 text-[#33A6F6]" />Paysplit</span></header>
      <main className="grid flex-1 place-items-center px-4 py-10">
        <form onSubmit={submit} noValidate className="w-full max-w-[420px] space-y-4">
          <div className="text-center"><h1 className="text-[22px] font-medium">Welcome back!</h1><p className="mt-1 text-[13px] text-[#667085]">Please enter your details, to log in to your account</p></div>
          <div><label htmlFor="a-e" className="mb-1.5 block text-[13px] font-medium text-[#344054]">Email</label><input id="a-e" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Enter your email" className={inputCls} autoFocus /></div>
          <div><label htmlFor="a-p" className="mb-1.5 block text-[13px] font-medium text-[#344054]">Password</label><div className="relative"><input id="a-p" type={show ? "text" : "password"} autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="••••••" className={`${inputCls} pr-12`} /><button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? "Hide password" : "Show password"} className="absolute right-4 top-1/2 -translate-y-1/2 text-[#344054]">{show ? "🙈" : "👁"}</button></div></div>
          <div className="flex items-center justify-between text-[13px]"><label className="flex items-center gap-2"><input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="accent-[#33A6F6]" />Remember for 30 days</label><Link href="/admin/forgot-password" className="text-[#33A6F6]">Forgot password</Link></div>
          {error && <ErrorText>{error}</ErrorText>}
          <button type="submit" disabled={busy} className={`${primaryBtn} w-full !h-14`}>{busy ? "Signing in…" : "Confirm"}</button>
        </form>
      </main>
      <footer className="flex flex-wrap items-center gap-3 border-t border-[#EAECF0] px-6 py-4 text-[12px] text-[#667085]"><span className="text-[#101828]">Paysplit {new Date().getFullYear()}</span><a href="#" className="underline">Terms of Use</a><a href="#" className="underline">Privacy Policy</a></footer>
    </div>
  );
}
