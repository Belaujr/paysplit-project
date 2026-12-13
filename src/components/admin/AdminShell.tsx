"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { LogoMark } from "../Logo";
import { api } from "../ui";

interface Admin { id: string; firstName: string; lastName: string; email: string }
const Ctx = createContext<Admin | null>(null);
export const useAdmin = () => useContext(Ctx);
export const naira = (n: string) => "₦" + Number(n).toLocaleString("en-NG", { maximumFractionDigits: 2 });
const TABS = [{ href: "/admin", label: "Overview" }, { href: "/admin/users", label: "Manage Users" }, { href: "/admin/settings", label: "Settings" }];

export default function AdminShell({ children }: { children: ReactNode }) {
  const path = usePathname(); const router = useRouter();
  const [admin, setAdmin] = useState<Admin | null>(null); const [menu, setMenu] = useState(false);

  useEffect(() => { // Only signed-in administrators get past this. The server checks again on every request.
    api("/api/auth/me").then((r) => (r.ok && r.data.isAdmin ? setAdmin(r.data) : router.replace("/admin/login")));
  }, [router]);
  async function signOut() { await api("/api/auth/logout", { method: "POST" }); router.replace("/admin/login"); }
  if (!admin) return <p className="p-10 text-center text-sm text-[#667085]">Loading…</p>;

  return (
    <Ctx.Provider value={admin}>
      <div className="min-h-screen bg-[#F6F8FB] font-[family-name:var(--font-inter)] text-[#101828]">
        <header className="sticky top-0 z-30 border-b border-[#EAECF0] bg-white">
          <div className="mx-auto flex h-14 max-w-[1240px] items-center justify-between px-4 sm:px-6">
            <Link href="/admin" className="flex items-center gap-2 text-[15px] font-medium"><LogoMark className="h-6 w-6 text-[#33A6F6]" />Paysplit <span className="rounded bg-[#F2F4F7] px-1.5 py-0.5 text-[10px] text-[#667085]">Admin</span></Link>
            <nav aria-label="Admin" className="flex gap-5 text-[13px] sm:gap-7">{TABS.map((t) => { const on = t.href === "/admin" ? path === "/admin" : path.startsWith(t.href); return <Link key={t.href} href={t.href} className={`relative content-center ${on ? "font-medium after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-[#33A6F6]" : "text-[#667085]"}`}>{t.label}</Link>; })}</nav>
            <div className="relative"><button onClick={() => setMenu((m) => !m)} className="flex h-9 items-center gap-2 rounded-lg border border-[#EAECF0] pl-1 pr-3 text-[13px]"><span className="grid h-7 w-7 place-items-center rounded-full bg-[#33A6F6] text-xs text-white">{admin.firstName[0]}</span>{admin.firstName}</button>
              {menu && <div className="absolute right-0 top-11 w-40 rounded-xl border bg-white p-1 text-[13px] shadow-lg"><Link href="/admin/settings" onClick={() => setMenu(false)} className="block rounded-lg px-3 py-2 hover:bg-[#F2F4F7]">Settings</Link><button onClick={signOut} className="block w-full rounded-lg px-3 py-2 text-left text-red-600 hover:bg-[#F2F4F7]">Sign out</button></div>}</div>
          </div>
        </header>
        {children}
      </div>
    </Ctx.Provider>
  );
}
