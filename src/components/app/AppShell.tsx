"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { LogoMark } from "../Logo";

type Money = { kobo: string; naira: string };
export interface DashboardData {
  user: { firstName: string; kycStatus: string };
  salaryAccount: { accountNumber: string; bankName: string | null; accountName: string | null } | null;
  balance: Money; salaryReceived: Money; totalAllocated: Money; allocationPercent: number | null;
  totalInWallets: Money; walletCount: number; activeRuleCount: number;
  partition: { wallets: Money; beneficiaries: Money; remaining: Money };
  nextExpectedSalaryDate: string | null;
  chart: { month: string; inflow: Money; outflow: Money }[];
  recent: { reference: string; description: string; type: string; status: string; amount: Money; date: string }[];
  wallets: { id: string; name: string; category: string; balance: Money }[];
  onboarding: { percent: number; steps: { signup: boolean; kyc: boolean; setup: boolean }; complete: boolean };
}
const Ctx = createContext<{ data: DashboardData | null; reload: () => void }>({ data: null, reload: () => {} });
export const useDashboard = () => useContext(Ctx);

export const naira = (n: string) => "₦" + Number(n).toLocaleString("en-NG", { maximumFractionDigits: 2 });
const TABS = [{ href: "/dashboard", label: "Dashboard" }, { href: "/transactions", label: "Transactions" }, { href: "/destination", label: "Destination" }, { href: "/split-rules", label: "Split Rules" }];

export default function AppShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [data, setData] = useState<DashboardData | null>(null);
  const [menu, setMenu] = useState<null | "profile" | "signout" | "onboard">(null);

  const reload = useCallback(async () => {
    const r = await fetch("/api/dashboard");
    if (r.status === 401) return router.replace("/"); // not signed in
    if (r.ok) setData(await r.json());
  }, [router]);
  useEffect(() => { reload(); }, [reload]);

  async function signOut() { await fetch("/api/auth/logout", { method: "POST" }); router.replace("/"); }
  const acct = data?.salaryAccount;

  return (
    <Ctx.Provider value={{ data, reload }}>
      <div className="min-h-screen bg-[#F6F8FB] font-[family-name:var(--font-inter)] text-[#101828]">
        <header className="sticky top-0 z-30 border-b border-[#EAECF0] bg-white">
          <div className="mx-auto flex h-14 max-w-[1240px] items-center justify-between px-4 sm:px-6">
            <Link href="/dashboard" className="flex items-center gap-2 text-[15px] font-medium"><LogoMark className="h-6 w-6 text-[#33A6F6]" />Paysplit</Link>
            <nav aria-label="Main" className="hidden gap-7 text-[13px] md:flex">
              {TABS.map((t) => (
                <Link key={t.href} href={t.href} className={`relative content-center ${path.startsWith(t.href) ? "font-medium after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-[#33A6F6]" : "text-[#667085]"}`}>{t.label}</Link>
              ))}
            </nav>
            <button onClick={() => setMenu("profile")} className="flex h-9 items-center gap-2 rounded-lg border border-[#EAECF0] pl-1 pr-3 text-[13px]">
              <span className="grid h-7 w-7 place-items-center rounded-full bg-[#33A6F6] text-xs font-medium text-white">{data?.user.firstName[0] ?? "·"}</span>{data?.user.firstName ?? ""}
            </button>
          </div>
        </header>
        {children}

        {menu && (
          <div className="fixed inset-0 z-50 bg-black/30 p-4 backdrop-blur-sm" onMouseDown={(e) => e.target === e.currentTarget && setMenu(null)}>
            <div role="dialog" aria-modal="true" className={`absolute rounded-2xl bg-white p-5 shadow-2xl ${menu === "signout" ? "left-1/2 top-1/3 w-[360px] max-w-[92vw] -translate-x-1/2" : "right-4 top-16 w-[320px] max-w-[92vw]"}`}>
              {menu === "profile" && (<>
                <b className="text-[14px]">{data?.user.firstName}</b><hr className="my-3" />
                {acct ? (<>
                  <p className="text-[11px] text-[#667085]">Account Number</p>
                  <p className="text-[24px] font-semibold">{acct.accountNumber} <button aria-label="Copy account number" onClick={() => navigator.clipboard?.writeText(acct.accountNumber)} className="text-base text-green-600">⧉</button></p>
                  <p className="mt-2 text-[11px] text-[#667085]">Account Name</p><p className="text-[13px] font-medium">{acct.accountName}</p>
                  <p className="mt-2 text-[11px] text-[#667085]">Bank Name</p><p className="text-[13px] font-medium">{acct.bankName}</p>
                </>) : <p className="rounded-lg bg-[#F3FAFF] p-3 text-[12px]">Your salary account number appears here once your identity is verified.</p>}
                <div className="mt-4 grid grid-cols-2 gap-2">
                  <button onClick={() => setMenu("signout")} className="h-11 rounded-xl border border-[#D0D5DD] text-[14px] text-[#344054]">Log Out</button>
                  <Link href="/settings" onClick={() => setMenu(null)} className="grid h-11 place-items-center rounded-xl bg-[#33A6F6] text-[14px] font-medium text-white">View Profile</Link>
                </div>
              </>)}
              {menu === "signout" && (<>
                <p className="text-[15px] font-medium">Sign out of Paysplit?</p>
                <p className="mt-1 text-[12px] text-[#667085]">If you sign out you’ll need to sign in again to access your account.</p>
                <div className="mt-4 grid grid-cols-2 gap-2"><button onClick={() => setMenu(null)} className="h-11 rounded-xl border border-[#D0D5DD] text-[14px]">Cancel</button><button onClick={signOut} className="h-11 rounded-xl bg-[#33A6F6] text-[14px] font-medium text-white">Sign out</button></div>
              </>)}
              {menu === "onboard" && data && (<>
                <p className="text-[12px] text-[#667085]">Complete Onboarding</p>
                <div className="mt-2 flex items-center justify-between gap-3">
                  <p className="text-[18px] font-semibold leading-tight">Complete your account setup</p>
                  <div className="grid h-14 w-14 shrink-0 place-items-center rounded-full text-[12px]" style={{ background: `conic-gradient(#33A6F6 ${data.onboarding.percent}%, #E8F3FC 0)` }}><span className="grid h-10 w-10 place-items-center rounded-full bg-white">{data.onboarding.percent}%</span></div>
                </div>
                <div className="mt-4 space-y-2 text-[13px]">
                  {[{ t: "Signup Account", s: "Create your PaySplit account", done: true, href: "" },
                    { t: "Complete KYC", s: "Verify using BVN or NIN", done: data.onboarding.steps.kyc, href: "/kyc" },
                    { t: "Setup Checklist", s: "Set your salary date, add a wallet and your first rule", done: data.onboarding.steps.setup, href: "/setup" }].map((x) => (
                    <div key={x.t} className="flex items-center justify-between gap-2 rounded-xl border p-3"><span><b>{x.t}</b><br /><small className="text-[#667085]">{x.s}</small></span>
                      {x.done ? <span className="rounded-full bg-green-50 px-2 py-0.5 text-[11px] text-green-700">✓ Done</span> : <Link href={x.href} className="rounded-lg bg-[#33A6F6] px-3 py-1.5 text-[12px] font-medium text-white">Start</Link>}</div>))}
                </div>
              </>)}
            </div>
          </div>
        )}
        <OnboardOpener open={() => setMenu("onboard")} />
      </div>
    </Ctx.Provider>
  );
}

// Lets the Dashboard's "Complete Onboarding" button open the checklist that lives in the shell.
function OnboardOpener({ open }: { open: () => void }) {
  useEffect(() => { const h = () => open(); window.addEventListener("open-onboarding", h); return () => window.removeEventListener("open-onboarding", h); }, [open]);
  return null;
}
