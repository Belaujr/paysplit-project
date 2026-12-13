"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ErrorText, Field, api, inputCls, outlineBtn, primaryBtn } from "../ui";
import { useDashboard } from "./AppShell";
import { BeneficiaryModal, WalletModal } from "./DestinationsView";
import { RuleModal } from "./SplitRulesView";

/** Four steps, matching what PaySplit actually needs: expected salary day, a wallet, a recipient (optional), a rule.
 *  Progress comes from real data, so the user can leave and come back and it picks up where they stopped. */
export default function SetupView() {
  const router = useRouter();
  const { reload } = useDashboard();
  const [day, setDay] = useState<number | null | undefined>(undefined);
  const [wallets, setWallets] = useState<{ id: string; name: string }[]>([]); const [bens, setBens] = useState(0); const [rules, setRules] = useState(0);
  const [pick, setPick] = useState("10"); const [error, setError] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  const [modal, setModal] = useState<null | "wallet" | "ben" | "rule">(null); const [skippedBen, setSkippedBen] = useState(false);

  const load = useCallback(async () => {
    const [p, w, b, r] = await Promise.all([api("/api/profile"), api("/api/wallets"), api("/api/beneficiaries"), api("/api/rules")]);
    setDay(p.data.profile?.expectedSalaryDay ?? null); setWallets(w.data.wallets ?? []); setBens((b.data.beneficiaries ?? []).length); setRules((r.data.rules ?? []).length);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function saveDay() {
    setBusy(true); setError(null);
    const r = await api("/api/profile/salary-date", { method: "PUT", body: { day: Number(pick) } });
    setBusy(false);
    if (!r.ok) return setError(r.data.error ?? "Could not save the date.");
    await load();
  }
  const done = [!!day, wallets.length > 0, bens > 0 || skippedBen, rules > 0];
  const current = done.findIndex((d) => !d);
  const finished = current === -1;
  const titles = [["Income", "Salary date"], ["Wallets", "Savings pocket"], ["Recipients", "Beneficiary"], ["Rules", "Split strategy"]];
  const finish = () => { reload(); router.push("/dashboard"); };
  const after = async () => { setModal(null); await load(); reload(); };

  if (day === undefined) return <p className="p-10 text-center text-sm text-[#667085]">Loading…</p>;
  return (
    <main className="mx-auto max-w-[640px] px-4 py-10 sm:px-6">
      <div className="rounded-3xl border border-[#E9EDF2] bg-white p-6 shadow-sm">
        <h1 className="text-center text-[20px] font-medium">Configure your Salary Partitions</h1>
        <p className="mt-1 text-center text-[12px] text-[#667085]">Complete 4 steps to activate automated salary distribution.</p>
        <ol className="mt-6 flex items-start justify-between">
          {titles.map(([t, s], i) => (<li key={t} className="flex-1 text-center"><span className={`mx-auto grid h-9 w-9 place-items-center rounded-lg text-[13px] ${done[i] ? "bg-[#33A6F6] text-white" : i === current ? "bg-[#E3F1FD] text-[#33A6F6]" : "bg-[#F2F4F7] text-[#98A2B3]"}`}>{done[i] ? "✓" : i + 1}</span><span className="mt-1 block text-[12px] font-medium">{t}</span><span className="block text-[10px] text-[#98A2B3]">{s}</span></li>))}
        </ol>
        {error && <div className="mt-4"><ErrorText>{error}</ErrorText></div>}

        <div className="mt-6 space-y-4">
          {current === 0 && (<><h2 className="text-[15px] font-medium">Salary Income Source</h2>
            <Field label="Expected payday day of month" htmlFor="s-day"><select id="s-day" value={pick} onChange={(e) => setPick(e.target.value)} className={inputCls}>{Array.from({ length: 31 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</select></Field>
            <p className="text-[12px] text-[#667085]">This is only an estimate to show your next expected salary. Splits run when your salary actually arrives. Short months use their last day.</p>
            <button disabled={busy} onClick={saveDay} className={`${primaryBtn} w-full`}>Next</button></>)}
          {current === 1 && (<><h2 className="text-[15px] font-medium">Create First Wallet</h2><p className="text-[13px] text-[#667085]">A wallet is a pocket inside PaySplit for savings, rent, bills and other goals.</p><button onClick={() => setModal("wallet")} className={`${primaryBtn} w-full`}>Create wallet</button></>)}
          {current === 2 && (<><h2 className="text-[15px] font-medium">Create First Recipient / Beneficiary</h2><p className="text-[13px] text-[#667085]">Save someone you pay regularly. You can skip this and add recipients later.</p><div className="grid gap-3 sm:grid-cols-2"><button onClick={() => setSkippedBen(true)} className={outlineBtn}>Skip for now</button><button onClick={() => setModal("ben")} className={primaryBtn}>Add recipient</button></div></>)}
          {current === 3 && (<><h2 className="text-[15px] font-medium">Create First Split Rule</h2><p className="text-[13px] text-[#667085]">Tell PaySplit how much of each salary goes where.</p><button onClick={() => setModal("rule")} className={`${primaryBtn} w-full`}>Create split rule</button></>)}
          {finished && (<div className="py-4 text-center"><p className="text-[15px] font-medium">You&rsquo;re all set</p><p className="mt-1 text-[13px] text-[#667085]">Your next salary will be split automatically once it arrives.</p><button onClick={finish} className={`${primaryBtn} mt-4 w-full`}>Complete Setup &amp; Launch Dashboard</button></div>)}
        </div>
        {!finished && <p className="mt-5 text-center text-[12px]"><Link href="/dashboard" className="text-[#667085]">Finish later</Link></p>}
      </div>

      {modal === "wallet" && <WalletModal onClose={() => setModal(null)} onSaved={after} />}
      {modal === "ben" && <BeneficiaryModal onClose={() => setModal(null)} onSaved={after} />}
      {modal === "rule" && <RuleModal preset={wallets[0] ? `WALLET:${wallets[0].id}` : null} taken={new Set()} onClose={() => setModal(null)} onSaved={after} />}
    </main>
  );
}
