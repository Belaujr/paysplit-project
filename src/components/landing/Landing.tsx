"use client";
import Image from "next/image";
import { useEffect, useState, type ReactNode } from "react";
import AuthModals, { type AuthView } from "../auth/AuthModals";
import { LogoMark } from "../Logo";

const Arrow = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 12h14M13 6l6 6-6 6" /></svg>
);

const AppleIcon = () => (
  <svg viewBox="0 0 24 24" className="h-6 w-6" fill="#fff" aria-hidden="true"><path d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701" /></svg>
);
const PlayIcon = () => (
  <svg viewBox="3 1 19 22" className="h-6 w-6" aria-hidden="true"><polygon fill="#00A0FF" points="4,2 4,22 13,12" /><polygon fill="#00E676" points="4,2 13,12 17,8" /><polygon fill="#FF3D57" points="4,22 13,12 17,16" /><polygon fill="#FFC400" points="17,8 21,12 17,16 13,12" /></svg>
);

// Simplified look-alike badges. Replace these with your official badge images once the app is in the stores and you have the real links.
function StoreBadge({ small, big, icon }: { small: string; big: string; icon: ReactNode }) {
  return (
    <a href="#" className="flex h-14 items-center gap-3 rounded-2xl bg-[#121212] px-5 text-white ring-1 ring-white/5">
      {icon}
      <span className="leading-tight"><span className="block text-[10px] text-white/80">{small}</span><span className="block text-[16px] font-medium">{big}</span></span>
    </a>
  );
}

export default function Landing() {
  const [view, setView] = useState<AuthView>(null);
  useEffect(() => { // "Back to sign in" links arrive as /?auth=login
    const a = new URLSearchParams(window.location.search).get("auth");
    if (a === "login" || a === "signup") setView(a);
  }, []);

  return (
    <main className="relative min-h-screen overflow-hidden bg-[#050607] font-[family-name:var(--font-inter)] text-white">
      {/* Your exported laptop image. It fades into the page on the left so the headline stays readable. */}
      <Image
        src="/hero-laptop.webp" alt="The PaySplit dashboard on a laptop" width={1800} height={1350} priority
        className="pointer-events-none absolute bottom-0 right-0 h-[105%] w-auto max-w-none select-none opacity-60 lg:opacity-100"
        style={{ WebkitMaskImage: "linear-gradient(to right, transparent 0%, #000 22%)", maskImage: "linear-gradient(to right, transparent 0%, #000 22%)" }}
      />

      <header className="relative z-10 mx-auto flex max-w-[1354px] items-center justify-between px-6 py-7 md:px-12">
        <a href="/" className="flex items-center gap-2 text-[17px] font-medium"><LogoMark className="h-6 w-6 text-[#33A6F6]" slash="#050607" />Paysplit</a>
        <nav aria-label="Main" className="hidden items-center gap-10 text-[15px] md:flex">
          <a href="#about" className="hover:text-white/80">About PaySplit</a>
          <a href="#blog" className="hover:text-white/80">Blog</a>
          <a href="#contact" className="hover:text-white/80">Contact</a>
        </nav>
        <div className="flex items-center gap-6">
          <button type="button" onClick={() => setView("login")} className="flex items-center gap-2 text-[15px] hover:text-white/80">Login <Arrow /></button>
          <button type="button" onClick={() => setView("signup")} className="flex h-14 items-center gap-2 rounded-2xl bg-[#35A6F4] px-6 text-[15px] font-medium transition hover:bg-[#1F96EA]">Get Started <Arrow /></button>
        </div>
      </header>

      <section className="relative z-10 mx-auto max-w-[1354px] px-6 pb-24 pt-10 md:px-12 lg:pt-24">
        <div className="max-w-[520px]">
          {/* The design's headline looks like Arial/Helvetica, not the UI font. */}
          <h1 className="font-[Arial,Helvetica,sans-serif] text-[44px] font-normal leading-[0.98] sm:text-[56px] lg:text-[64px]">
            We automate <br className="hidden sm:block" />salary partitions <br className="hidden sm:block" />that ignite <br className="hidden sm:block" />financial clarity.
          </h1>
          <div className="mt-8 flex flex-wrap gap-4">
            <StoreBadge small="Download on the" big="App Store" icon={<AppleIcon />} />
            <StoreBadge small="Get it on" big="Google Play" icon={<PlayIcon />} />
          </div>
        </div>
      </section>

      <AuthModals view={view} onView={setView} />
    </main>
  );
}
