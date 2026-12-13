"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ErrorText, Field, Modal, api, inputCls, outlineBtn, primaryBtn } from "../ui";
import { naira } from "./AppShell";

interface Wallet { id: string; name: string; category: string; balance: { naira: string }; target: { naira: string } | null; progressPercent: number | null; createdAt: string }
interface Beneficiary { id: string; name: string; category: string; bankName: string; accountNumber: string; accountName: string | null; createdAt: string }

const WALLET_CATEGORIES = ["Savings", "Emergency", "Rent", "Bills", "Education", "Travel", "Investment", "Other"];
const BENEFICIARY_CATEGORIES = ["Family", "Personal", "Rent", "Utilities", "Education", "Bills", "Other"];
const TINTS = ["from-[#E4F7EA]", "from-[#FDE9E4]", "from-[#EFE7FC]", "from-[#E3F1FD]"];
const date = (d: string) => new Date(d).toLocaleDateString("en-NG", { month: "short", day: "numeric", year: "numeric" });
const panel = "rounded-[20px] border border-[#E9EDF2] bg-white p-5";

export default function DestinationsView() {
  const router = useRouter();
  const [tab, setTab] = useState<"wallets" | "beneficiaries">("wallets");
  const [wallets, setWallets] = useState<Wallet[] | null>(null);
  const [bens, setBens] = useState<Beneficiary[] | null>(null);
  const [modal, setModal] = useState<null | "wallet" | "beneficiary">(null);

  const load = useCallback(async () => {
    const [w, b] = await Promise.all([api("/api/wallets"), api("/api/beneficiaries")]);
    setWallets(w.ok ? w.data.wallets : []);
    setBens(b.ok ? b.data.beneficiaries : []);
  }, []);
  useEffect(() => { load(); }, [load]);
  // The Dashboard's "Create Wallet" button links here with ?create=wallet
  useEffect(() => { if (new URLSearchParams(window.location.search).get("create") === "wallet") setModal("wallet"); }, []);

  const afterSave = async (kind: "WALLET" | "BENEFICIARY", id: string, thenRule: boolean) => {
    await load(); setModal(null);
    if (thenRule) router.push(`/split-rules?new=${kind}:${id}`); // this screen preselects the destination
  };

  return (
    <main className="mx-auto max-w-[1240px] px-4 py-6 sm:px-6">
      <h1 className="text-[24px] font-medium">Destinations</h1>
      <p className="mt-1 text-[12px] text-[#667085]"><Link href="/dashboard" className="text-[#33A6F6]">Dashboard</Link> / Destinations</p>

      <div className={`${panel} mt-5`}>
        <div className="flex items-center justify-between gap-3">
          <div className="rounded-lg bg-[#F2F4F7] p-1 text-[13px]">
            {(["wallets", "beneficiaries"] as const).map((t) => (
              <button key={t} onClick={() => setTab(t)} className={`rounded-md px-4 py-1.5 ${tab === t ? "bg-white font-medium shadow-sm" : "text-[#667085]"}`}>{t === "wallets" ? "Wallets" : "Beneficiary"}</button>))}
          </div>
          <button onClick={() => setModal(tab === "wallets" ? "wallet" : "beneficiary")} className={`${primaryBtn} !h-10 !text-[13px]`}>{tab === "wallets" ? "+ Create Wallet" : "+ Add beneficiary"}</button>
        </div>

        {tab === "wallets" && (wallets === null ? <p className="py-10 text-center text-sm text-[#667085]">Loading…</p> : wallets.length === 0 ? (
          <div className="py-14 text-center"><p className="font-medium">No wallets created</p><p className="text-[13px] text-[#667085]">Create a wallet to start setting money aside from your salary.</p></div>
        ) : (
          <div className="mt-5 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {wallets.map((w, i) => (
              <div key={w.id} className={`rounded-2xl border border-[#E9EDF2] bg-gradient-to-br ${TINTS[i % 4]} to-white p-4`}>
                <div className="flex items-start justify-between"><div><p className="text-[14px] font-medium">{w.name}</p><p className="text-[11px] text-[#667085]">{w.category}</p></div><p className="text-[18px] font-semibold">{naira(w.balance.naira)}</p></div>
                {w.target ? (<><div className="mt-5 flex justify-between text-[11px] text-[#667085]"><span>Target: {naira(w.target.naira)}</span><span>{Math.round(w.progressPercent ?? 0)}%</span></div>
                  <div className="mt-1 h-2 rounded-full bg-white/80"><div className="h-2 rounded-full bg-[#111]" style={{ width: `${Math.min(100, w.progressPercent ?? 0)}%` }} /></div></>) : <p className="mt-5 text-[11px] text-[#667085]">No target set</p>}
                <div className="mt-4 flex justify-between text-[11px] text-[#667085]"><span>Created: {date(w.createdAt)}</span><Link href={`/destination/${w.id}`} className="text-[#101828]">View wallet →</Link></div>
              </div>))}
          </div>))}

        {tab === "beneficiaries" && (bens === null ? <p className="py-10 text-center text-sm text-[#667085]">Loading…</p> : bens.length === 0 ? (
          <div className="py-14 text-center"><p className="font-medium">No beneficiaries saved</p><p className="text-[13px] text-[#667085]">Save someone you pay regularly, then add a split rule for them.</p></div>
        ) : (
          <div className="mt-5 overflow-x-auto"><table className="w-full min-w-[560px] text-left text-[13px]"><thead className="text-[12px] text-[#667085]"><tr><th className="py-2 font-normal">Recipient / Entity</th><th className="font-normal">Bank Name</th><th className="font-normal">Account Number</th><th className="font-normal">Category</th><th className="font-normal">Added</th></tr></thead><tbody>
            {bens.map((b) => (<tr key={b.id} className="border-t"><td className="py-3"><Link href={`/destination/beneficiary/${b.id}`} className="text-[#101828] hover:text-[#33A6F6]">{b.name}</Link></td><td>{b.bankName}</td><td>{b.accountNumber}</td><td><span className="rounded bg-[#F2F4F7] px-2 py-0.5 text-[12px]">{b.category}</span></td><td>{date(b.createdAt)}</td></tr>))}</tbody></table></div>))}
      </div>

      {modal === "wallet" && <WalletModal onClose={() => setModal(null)} onSaved={(id, rule) => afterSave("WALLET", id, rule)} />}
      {modal === "beneficiary" && <BeneficiaryModal onClose={() => setModal(null)} onSaved={(id, rule) => afterSave("BENEFICIARY", id, rule)} />}
    </main>
  );
}

export function WalletModal({ onClose, onSaved }: { onClose: () => void; onSaved: (id: string, thenRule: boolean) => void }) {
  const [name, setName] = useState(""); const [category, setCategory] = useState("Savings");
  const [target, setTarget] = useState(""); const [noTarget, setNoTarget] = useState(false);
  const [description, setDescription] = useState(""); const [error, setError] = useState<string | null>(null); const [busy, setBusy] = useState(false);

  async function save(thenRule: boolean) {
    setError(null);
    if (!name.trim()) return setError("Enter a wallet name.");
    setBusy(true);
    const r = await api("/api/wallets", { method: "POST", body: { name, category, description: description || null, targetAmount: noTarget || !target.trim() ? null : target.replace(/,/g, "") } });
    setBusy(false);
    if (!r.ok) return setError(r.data.fields?.length ? "Check the target amount: use a positive number with at most 2 decimals." : r.data.error ?? "Could not create the wallet.");
    onSaved(r.data.wallet.id, thenRule);
  }

  return (
    <Modal title="Create New Wallet" onClose={onClose}>
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Wallet Name *" htmlFor="w-name"><input id="w-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g Children school fees" className={inputCls} autoFocus /></Field>
          <Field label="Select Category" htmlFor="w-cat"><select id="w-cat" value={category} onChange={(e) => setCategory(e.target.value)} className={inputCls}>{WALLET_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></Field>
        </div>
        <Field label="Budget Target Amount (₦)" htmlFor="w-target"><input id="w-target" inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} disabled={noTarget} placeholder="e.g ₦1,500,000" className={inputCls} /></Field>
        <label className="flex items-center gap-2 text-[13px] text-[#344054]"><input type="checkbox" checked={noTarget} onChange={(e) => setNoTarget(e.target.checked)} className="accent-[#33A6F6]" />No Targeted Amount</label>
        <Field label="Description (optional)" htmlFor="w-desc"><input id="w-desc" value={description} onChange={(e) => setDescription(e.target.value)} className={inputCls} /></Field>
        <p className="text-[12px] text-[#667085]">A target only tracks your progress. It doesn&rsquo;t lock the money.</p>
        {error && <ErrorText>{error}</ErrorText>}
        <div className="grid gap-3 sm:grid-cols-2 sm:border-t sm:pt-4"><button disabled={busy} onClick={() => save(false)} className={outlineBtn}>Save Wallet</button><button disabled={busy} onClick={() => save(true)} className={primaryBtn}>Save and Create Split Rule</button></div>
      </div>
    </Modal>
  );
}

export function BeneficiaryModal({ onClose, onSaved }: { onClose: () => void; onSaved: (id: string, thenRule: boolean) => void }) {
  const [banks, setBanks] = useState<{ name: string; code: string }[]>([]);
  const [bankCode, setBankCode] = useState(""); const [acct, setAcct] = useState("");
  const [lookup, setLookup] = useState<{ state: "idle" | "loading" | "ok" | "fail"; name?: string }>({ state: "idle" });
  const [name, setName] = useState(""); const [category, setCategory] = useState("Family"); const [narration, setNarration] = useState("");
  const [error, setError] = useState<string | null>(null); const [busy, setBusy] = useState(false);

  useEffect(() => { api("/api/banks").then((r) => r.ok ? setBanks(r.data.banks) : setError("The bank list is unavailable right now. Try again shortly.")); }, []);
  // Look up the account holder's name as soon as we have a bank and 10 digits (FR-12)
  useEffect(() => {
    if (!bankCode || acct.length !== 10) return setLookup({ state: "idle" });
    let live = true; setLookup({ state: "loading" });
    api("/api/beneficiaries/resolve", { method: "POST", body: { bankCode, accountNumber: acct } }).then((r) => {
      if (!live) return;
      if (r.ok) { setLookup({ state: "ok", name: r.data.accountName }); setName((n) => n || r.data.accountName); } else setLookup({ state: "fail" });
    });
    return () => { live = false; };
  }, [bankCode, acct]);

  async function save(thenRule: boolean) {
    setError(null); setBusy(true);
    const r = await api("/api/beneficiaries", { method: "POST", body: { name, category, bankCode, accountNumber: acct, narration: narration || undefined } });
    setBusy(false);
    if (!r.ok) return setError(r.data.error ?? "Could not save this beneficiary.");
    onSaved(r.data.beneficiary.id, thenRule);
  }
  const ready = lookup.state === "ok" && name.trim().length > 0;

  return (
    <Modal title="Add Recipient/Beneficiary" onClose={onClose}>
      <div className="space-y-4">
        <Field label="Bank Name *" htmlFor="b-bank"><select id="b-bank" value={bankCode} onChange={(e) => setBankCode(e.target.value)} className={inputCls}><option value="">e.g Access bank</option>{banks.map((b) => <option key={b.code} value={b.code}>{b.name}</option>)}</select></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Account Number (10 Digits)" htmlFor="b-acct"><input id="b-acct" inputMode="numeric" maxLength={10} value={acct} onChange={(e) => setAcct(e.target.value.replace(/\D/g, ""))} placeholder="e.g 1234567898" className={inputCls} /></Field>
          <Field label="Select Category" htmlFor="b-cat"><select id="b-cat" value={category} onChange={(e) => setCategory(e.target.value)} className={inputCls}>{BENEFICIARY_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></Field>
        </div>
        <div aria-live="polite" className="-mt-2 text-[12px]">
          {lookup.state === "loading" && <span className="text-[#667085]">Checking account…</span>}
          {lookup.state === "ok" && <span className="font-medium text-green-600">✓ {lookup.name}</span>}
          {lookup.state === "fail" && <span className="text-red-600">We couldn&rsquo;t verify this account. Check the bank and number.</span>}
        </div>
        <Field label="Beneficiary name *" htmlFor="b-name"><input id="b-name" value={name} onChange={(e) => setName(e.target.value)} className={inputCls} /></Field>
        <Field label="Payment Narration / Reference Note (optional)" htmlFor="b-nar"><input id="b-nar" value={narration} maxLength={100} onChange={(e) => setNarration(e.target.value)} placeholder="e.g., payment for rent" className={inputCls} /></Field>
        {error && <ErrorText>{error}</ErrorText>}
        <div className="grid gap-3 sm:grid-cols-2 sm:border-t sm:pt-4"><button disabled={!ready || busy} onClick={() => save(false)} className={outlineBtn}>Save Beneficiary</button><button disabled={!ready || busy} onClick={() => save(true)} className={primaryBtn}>Save and Create Split Rule</button></div>
      </div>
    </Modal>
  );
}
