"use client";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { LogoMark } from "../Logo";

export type AuthView = "login" | "signup" | "verify" | "welcome" | null;

const BLUE = "#33A6F6";
const inputCls =
  "h-14 w-full rounded-xl border border-[#D0D5DD] bg-white px-4 text-[15px] text-[#101828] placeholder:text-[#98A2B3] outline-none transition focus:border-[#33A6F6] focus:ring-4 focus:ring-[#33A6F6]/15";
const primaryBtn =
  "h-14 w-full rounded-xl bg-[#33A6F6] text-[15px] font-medium text-white transition hover:bg-[#1F96EA] disabled:cursor-not-allowed disabled:opacity-60";

async function post(url: string, body: unknown) {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

/* ---------- small pieces ---------- */
const CloseIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
);
const EyeIcon = ({ off }: { off?: boolean }) => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" />
    {off && <path d="M4 4l16 16" />}
  </svg>
);

function Modal({ children, onClose, width = "max-w-[508px]", labelledBy }: { children: ReactNode; onClose: () => void; width?: string; labelledBy: string }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-md" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-labelledby={labelledBy} className={`relative max-h-[calc(100vh-2rem)] w-full ${width} overflow-y-auto rounded-3xl bg-white font-[family-name:var(--font-inter)] shadow-2xl`}>
        <button type="button" onClick={onClose} aria-label="Close" className="absolute right-5 top-5 rounded-md p-1 text-[#667085] hover:bg-[#F2F4F7]"><CloseIcon /></button>
        {children}
      </div>
    </div>
  );
}

function Header({ id, title, subtitle }: { id: string; title: string; subtitle: ReactNode }) {
  return (
    <div className="px-[22px] pt-6 text-center">
      <LogoMark className="mx-auto h-10 w-10 text-[#0B0B0C]" />
      <h2 id={id} className="mt-3 text-[22px] font-medium text-[#101828]">{title}</h2>
      <p className="mt-1 text-[13px] text-[#667085]">{subtitle}</p>
    </div>
  );
}

function Field({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="mb-2 block text-[13px] font-medium text-[#344054]">{label}</label>
      {children}
    </div>
  );
}

function PasswordInput({ id, value, onChange, placeholder, autoComplete }: { id: string; value: string; onChange: (v: string) => void; placeholder?: string; autoComplete: string }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input id={id} type={show ? "text" : "password"} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} autoComplete={autoComplete} className={`${inputCls} pr-12`} />
      <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? "Hide password" : "Show password"} className="absolute right-4 top-1/2 -translate-y-1/2 text-[#344054]"><EyeIcon off={show} /></button>
    </div>
  );
}

const Alert = ({ children, tone = "error" }: { children: ReactNode; tone?: "error" | "info" }) => (
  <p role={tone === "error" ? "alert" : "status"} className={`rounded-lg px-3 py-2 text-[13px] ${tone === "error" ? "bg-red-50 text-red-700" : "bg-sky-50 text-sky-800"}`}>{children}</p>
);

const linkCls = "font-medium text-[#33A6F6] underline underline-offset-2";

/* ---------- the four screens ---------- */
export default function AuthModals({ view, onView }: { view: AuthView; onView: (v: AuthView) => void }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const password = useRef(""); // kept in memory only, so we can sign the user in right after they verify their email
  const [firstName, setFirstName] = useState("");
  const [demoCode, setDemoCode] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const close = () => { password.current = ""; setNotice(null); onView(null); };
  if (!view) return null;

  if (view === "login")
    return (
      <LoginModal
        notice={notice}
        initialEmail={email}
        onClose={close}
        onSwitch={() => { setNotice(null); onView("signup"); }}
        onNeedsVerification={(e, p) => { setEmail(e); password.current = p; setNotice("Please verify your email. We've sent you a new code."); onView("verify"); }}
        onSuccess={() => { close(); router.push("/dashboard"); }}
      />
    );

  if (view === "signup")
    return (
      <SignupModal
        onClose={close}
        onSwitch={() => onView("login")}
        onCreated={(e, p, c) => { setEmail(e); password.current = p; setNotice(null); setDemoCode(c ?? null); onView("verify"); }}
      />
    );

  if (view === "verify")
    return (
      <VerifyModal
        demoCode={demoCode}
        email={email}
        notice={notice}
        onClose={close}
        onVerified={async () => {
          const l = await post("/api/auth/login", { email, password: password.current, remember: false });
          password.current = "";
          if (!l.ok) { setNotice("Your email is verified. Please sign in."); onView("login"); return; }
          setFirstName(l.data.user.firstName);
          setNotice(null);
          onView("welcome");
        }}
      />
    );

  return <WelcomeModal name={firstName} onClose={close} onDashboard={() => { close(); router.push("/dashboard"); }} onKyc={() => { close(); router.push("/kyc"); }} />;
}

function LoginModal(props: { notice: string | null; initialEmail: string; onClose: () => void; onSwitch: () => void; onSuccess: () => void; onNeedsVerification: (email: string, password: string) => void }) {
  const [email, setEmail] = useState(props.initialEmail);
  const [pw, setPw] = useState("");
  const [remember, setRemember] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null); setInfo(null);
    if (!email.trim() || !pw) return setError("Enter your email and password.");
    setBusy(true);
    const r = await post("/api/auth/login", { email: email.trim(), password: pw, remember });
    if (r.ok) return props.onSuccess();
    if (r.data.code === "EMAIL_NOT_VERIFIED") {
      await post("/api/auth/resend-code", { email: email.trim() });
      return props.onNeedsVerification(email.trim(), pw);
    }
    setBusy(false);
    setError(r.data.error ?? "Could not sign in. Please try again.");
  }

  return (
    <Modal onClose={props.onClose} labelledBy="login-title">
      <Header id="login-title" title="Welcome back!" subtitle="Please enter your details, to log in to your account" />
      <form onSubmit={submit} noValidate>
        <div className="space-y-4 px-[22px] pb-5 pt-5">
          {props.notice && <Alert tone="info">{props.notice}</Alert>}
          <Field id="login-email" label="Email"><input id="login-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Enter your email" className={inputCls} autoFocus /></Field>
          <Field id="login-password" label="Password"><PasswordInput id="login-password" value={pw} onChange={setPw} placeholder="••••••" autoComplete="current-password" /></Field>
          <div className="flex items-center justify-between text-[13px]">
            <label className="flex cursor-pointer items-center gap-2 text-[#344054]">
              <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="h-4 w-4 rounded border-[#D0D5DD] accent-[#33A6F6]" />
              Remember for 30 days
            </label>
            <a href="/forgot-password" className="text-[#33A6F6]">Forgot password</a>
          </div>
          {info && <Alert tone="info">{info}</Alert>}
          {error && <Alert>{error}</Alert>}
        </div>
        <div className="border-t border-[#EAECF0] px-[22px] pb-5 pt-5">
          <button type="submit" disabled={busy} className={primaryBtn}>{busy ? "Signing in…" : "Confirm"}</button>
          <p className="mt-4 text-center text-[14px] text-[#667085]">Don&rsquo;t have an account? <button type="button" onClick={props.onSwitch} className={linkCls}>Create One</button></p>
        </div>
      </form>
    </Modal>
  );
}

function SignupModal(props: { onClose: () => void; onSwitch: () => void; onCreated: (email: string, password: string, demoCode?: string) => void }) {
  const [f, setF] = useState({ firstName: "", lastName: "", email: "", password: "", confirmPassword: "" });
  const [error, setError] = useState<string | null>(null);
  const [reqs, setReqs] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (v: string) => setF((p) => ({ ...p, [k]: v }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null); setReqs([]);
    if (!f.firstName.trim() || !f.lastName.trim() || !f.email.trim() || !f.password || !f.confirmPassword) return setError("Please fill in all fields.");
    if (!/^\S+@\S+\.\S+$/.test(f.email.trim())) return setError("Enter a valid email address.");
    if (f.password !== f.confirmPassword) return setError("Passwords do not match.");
    setBusy(true);
    const r = await post("/api/auth/register", { ...f, email: f.email.trim() });
    if (r.ok) return props.onCreated(f.email.trim().toLowerCase(), f.password, r.data.demoCode);
    setBusy(false);
    setError(r.data.error ?? "Could not create your account. Please try again.");
    if (Array.isArray(r.data.requirements)) setReqs(r.data.requirements);
  }

  return (
    <Modal onClose={props.onClose} labelledBy="signup-title">
      <Header id="signup-title" title="Create an account" subtitle="Enter your email to create account" />
      <form onSubmit={submit} noValidate>
        <div className="space-y-4 px-[22px] pb-5 pt-5">
          <div className="grid grid-cols-2 gap-4">
            <Field id="su-first" label="First Name"><input id="su-first" autoComplete="given-name" value={f.firstName} onChange={(e) => set("firstName")(e.target.value)} placeholder="Enter first name" className={inputCls} autoFocus /></Field>
            <Field id="su-last" label="Last Name"><input id="su-last" autoComplete="family-name" value={f.lastName} onChange={(e) => set("lastName")(e.target.value)} placeholder="Enter last name" className={inputCls} /></Field>
          </div>
          {/* Label changed from "Email or phone number": the verification code is sent by email. */}
          <Field id="su-email" label="Email"><input id="su-email" type="email" autoComplete="email" value={f.email} onChange={(e) => set("email")(e.target.value)} placeholder="Enter your email" className={inputCls} /></Field>
          {/* NOT in the Figma, but required by the PRD (FR-01) and by the login screen. */}
          <Field id="su-pw" label="Password"><PasswordInput id="su-pw" value={f.password} onChange={set("password")} placeholder="Create a password" autoComplete="new-password" /></Field>
          <Field id="su-pw2" label="Confirm password"><PasswordInput id="su-pw2" value={f.confirmPassword} onChange={set("confirmPassword")} placeholder="Re-enter your password" autoComplete="new-password" /></Field>
          <p className="-mt-1 text-[12px] text-[#667085]">At least 8 characters, with an uppercase letter, a lowercase letter and a number.</p>
          {error && <Alert>{error}{reqs.length > 0 && <span className="mt-1 block">Needs: {reqs.join(", ").toLowerCase()}.</span>}</Alert>}
        </div>
        <div className="border-t border-[#EAECF0] px-[22px] pb-5 pt-5">
          <button type="submit" disabled={busy} className={primaryBtn}>{busy ? "Creating account…" : "Confirm"}</button>
          <p className="mt-4 text-center text-[14px] text-[#667085]">Already have an account? <button type="button" onClick={props.onSwitch} className={linkCls}>Sign in</button></p>
        </div>
      </form>
    </Modal>
  );
}

function VerifyModal(props: { demoCode?: string | null; email: string; notice: string | null; onClose: () => void; onVerified: () => Promise<void> }) {
  const [digits, setDigits] = useState<string[]>(Array(6).fill(""));
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(props.notice);
  const [demo, setDemo] = useState<string | null>(props.demoCode ?? null); // demo mode only: the server hands us the code
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const code = digits.join("");

  useEffect(() => { refs.current[0]?.focus(); }, []);
  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  function fill(start: number, raw: string) {
    const chars = raw.replace(/\D/g, "").slice(0, 6 - start).split("");
    if (!chars.length) return;
    setDigits((d) => { const n = [...d]; chars.forEach((c, i) => (n[start + i] = c)); return n; });
    refs.current[Math.min(start + chars.length, 5)]?.focus();
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (code.length !== 6) return;
    setError(null); setInfo(null); setBusy(true);
    const r = await post("/api/auth/verify-email", { email: props.email, code });
    if (!r.ok) {
      setBusy(false);
      setError(r.data.error ?? "Invalid or expired code.");
      setDigits(Array(6).fill(""));
      refs.current[0]?.focus();
      return;
    }
    await props.onVerified();
  }

  async function resend() {
    if (cooldown > 0) return;
    setError(null);
    const r = await post("/api/auth/resend-code", { email: props.email });
    if (r.data.demoCode) setDemo(r.data.demoCode);
    setInfo("A new code is on its way.");
    setCooldown(30);
  }

  return (
    <Modal onClose={props.onClose} labelledBy="verify-title">
      <Header id="verify-title" title="Please check your email" subtitle={<>We&rsquo;ve sent a code to {props.email}</>} />
      <form onSubmit={submit} noValidate className="px-[22px] pb-5 pt-6">
        {demo && <p role="status" className="mb-3 rounded-lg bg-amber-50 p-3 text-center text-[13px] text-amber-900">Demo mode: your code is <b>{demo}</b>. <button type="button" onClick={() => setDigits(demo.split(""))} className="underline">Fill it in</button></p>}
        <div className="flex justify-center gap-3" role="group" aria-label="6-digit verification code">
          {digits.map((d, i) => (
            <input
              key={i}
              ref={(el) => { refs.current[i] = el; }}
              value={d}
              inputMode="numeric"
              autoComplete={i === 0 ? "one-time-code" : "off"}
              aria-label={`Digit ${i + 1}`}
              maxLength={6}
              onChange={(e) => fill(i, e.target.value)}
              onPaste={(e) => { e.preventDefault(); fill(i, e.clipboardData.getData("text")); }}
              onKeyDown={(e) => {
                if (e.key === "Backspace" && !digits[i] && i > 0) refs.current[i - 1]?.focus();
                if (e.key === "ArrowLeft" && i > 0) refs.current[i - 1]?.focus();
                if (e.key === "ArrowRight" && i < 5) refs.current[i + 1]?.focus();
              }}
              className="h-14 w-14 rounded-xl border border-[#D0D5DD] text-center text-[22px] text-[#101828] outline-none transition focus:border-[#33A6F6] focus:ring-4 focus:ring-[#33A6F6]/15"
            />
          ))}
        </div>
        <p className="mt-3 text-center text-[13px] text-[#667085]">
          Didn&rsquo;t get a code?{" "}
          <button type="button" onClick={resend} disabled={cooldown > 0} className="text-[#344054] underline underline-offset-2 disabled:no-underline disabled:opacity-60">
            {cooldown > 0 ? `Resend in ${cooldown}s` : "Click to resend"}
          </button>.
        </p>
        <div className="mt-3 space-y-2">{info && <Alert tone="info">{info}</Alert>}{error && <Alert>{error}</Alert>}</div>
        <button type="submit" disabled={busy || code.length !== 6} className={`${primaryBtn} mt-4`}>{busy ? "Verifying…" : "Verify email"}</button>
      </form>
    </Modal>
  );
}

function WelcomeModal(props: { name: string; onClose: () => void; onDashboard: () => void; onKyc: () => void }) {
  const steps = [
    { tag: "Step 1", title: "Profile & Identity Verification", sub: "Biometric liveness" },
    { tag: "Step 2", title: "Setup Checklist", sub: "Income, vaults & rules" },
  ];
  return (
    <Modal onClose={props.onClose} labelledBy="welcome-title" width="max-w-[754px]">
      <div className="relative flex h-[230px] items-center justify-center overflow-hidden">
        <div aria-hidden className="absolute inset-0" style={{ background: "repeating-conic-gradient(from 0deg at 50% 52%, #EDEDF0 0deg 11deg, transparent 11deg 22deg)", WebkitMaskImage: "radial-gradient(circle at 50% 52%, black 0%, transparent 62%)", maskImage: "radial-gradient(circle at 50% 52%, black 0%, transparent 62%)" }} />
        <div className="relative grid h-[134px] w-[134px] place-items-center rounded-full" style={{ background: "linear-gradient(180deg,#05121B 0%,#309AE6 100%)" }}>
          <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
        </div>
      </div>
      <div className="px-6 text-center">
        <h2 id="welcome-title" className="text-[22px] font-medium text-[#101828]">Welcome to PaySplit{props.name ? `, ${props.name}` : ""}</h2>
        <p className="mx-auto mt-1 max-w-[480px] text-[13px] leading-5 text-[#667085]">Your account and security credentials are confirmed. Let&rsquo;s personalise your profile and set up your salary partitions in under 3 minutes.</p>
      </div>
      <div className="mt-5 grid gap-3 px-6 sm:grid-cols-2">
        {steps.map((s) => (
          <div key={s.tag} className="rounded-3xl border border-[#EAECF0] p-5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F2F4F7] px-3 py-1 text-[12px] text-[#667085]">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="#98A2B3" aria-hidden><path d="M12 2l3 6.9 7.5.7-5.7 5 1.7 7.4L12 18l-6.5 4 1.7-7.4-5.7-5 7.5-.7z" /></svg>{s.tag}
            </span>
            <p className="mt-3 text-[16px] font-semibold text-[#101828]">{s.title}</p>
            <p className="mt-1 text-[13px] text-[#667085]">{s.sub}</p>
          </div>
        ))}
      </div>
      <div className="mt-5 grid gap-3 border-t border-[#EAECF0] p-6 sm:grid-cols-2">
        <button type="button" onClick={props.onDashboard} className="h-14 rounded-xl border border-[#D0D5DD] bg-white text-[15px] text-[#344054] transition hover:bg-[#F9FAFB]">Go to Dashboard</button>
        <button type="button" onClick={props.onKyc} className={primaryBtn}>Continue to KYC</button>
      </div>
    </Modal>
  );
}
