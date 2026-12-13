"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ErrorText, Field, Modal, api, inputCls, outlineBtn, primaryBtn } from "../ui";
import { naira, useDashboard } from "./AppShell";

interface Rule { id: string; name: string; status: "DRAFT" | "ACTIVE" | "PAUSED"; priority: number; destinationType: "WALLET" | "BENEFICIARY"; destinationId: string; destinationName: string; method: "FIXED" | "PERCENTAGE"; value: { naira?: string; percent?: string }; createdAt: string }
const BADGE = { ACTIVE: "bg-green-50 text-green-700", PAUSED: "bg-amber-50 text-amber-700", DRAFT: "bg-[#F2F4F7] text-[#667085]" };
const panel = "rounded-[20px] border border-[#E9EDF2] bg-white p-5";
const when = (d: string) => new Date(d).toLocaleDateString("en-NG", { month: "short", day: "numeric", year: "numeric" });
const valueText = (r: Pick<Rule, "method" | "value">) => (r.method === "FIXED" ? naira(r.value.naira!) : `${r.value.percent}%`);

export default function SplitRulesView() {
  const { data, reload } = useDashboard();
  const [rules, setRules] = useState<Rule[] | null>(null);
  const [nextDate, setNextDate] = useState<string | null>(null);
  const [filter, setFilter] = useState<"ALL" | Rule["status"]>("ALL");
  const [modal, setModal] = useState<null | "new" | "run">(null);
  const [preset, setPreset] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [editing, setEditing] = useState<Rule | null>(null);

  const load = useCallback(async () => {
    const r = await api("/api/rules");
    if (r.ok) { setRules(r.data.rules); setNextDate(r.data.nextExpectedSalaryDate); }
  }, []);
  useEffect(() => {
    load();
    const n = new URLSearchParams(window.location.search).get("new"); // from "Save and Create Split Rule"
    if (n) { setPreset(n); setModal("new"); }
  }, [load]);

  useEffect(() => { // "Reconfigure Rule" links here with ?edit=<rule id>
    if (!rules) return;
    const id = new URLSearchParams(window.location.search).get("edit");
    const r = id ? rules.find((x) => x.id === id) : null;
    if (r) setEditing(r);
  }, [rules === null]); // eslint-disable-line react-hooks/exhaustive-deps

  async function act(id: string, action: "activate" | "pause" | "delete") {
    setNotice(null);
    if (action === "delete" && !window.confirm("Delete this rule? Past splits stay in your history.")) return;
    const r = action === "delete" ? await api(`/api/rules/${id}`, { method: "DELETE" }) : await api(`/api/rules/${id}/${action}`, { method: "POST", body: action === "activate" ? { confirm: true } : undefined });
    if (!r.ok) setNotice(r.data.error ?? "That didn't work. Please try again.");
    await load(); reload();
  }

  const shown = (rules ?? []).filter((r) => filter === "ALL" || r.status === filter);
  const taken = new Set((rules ?? []).map((r) => r.destinationId));
  const pct = Math.min(100, data?.allocationPercent ?? 0);

  return (
    <main className="mx-auto max-w-[1240px] px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h1 className="text-[24px] font-medium">Split Rules</h1><p className="mt-1 text-[12px] text-[#667085]"><Link href="/dashboard" className="text-[#33A6F6]">Dashboard</Link> / Split Rules</p></div>
        <div className="flex gap-2"><button onClick={() => setModal("run")} className={`${outlineBtn} !h-10 !text-[13px]`}>Run Now</button><button onClick={() => { setPreset(null); setModal("new"); }} className={`${primaryBtn} !h-10 !text-[13px]`}>+ Add New Rule</button></div>
      </div>

      <div className={`${panel} mt-5`}>
        <div className="rounded-2xl bg-gradient-to-b from-[#EAF5FE] to-white p-5">
          <div className="flex flex-wrap justify-between gap-4">
            <div><p className="text-[11px] text-[#667085]">Salary received this month</p><p className="text-[26px] font-semibold">{naira(data?.salaryReceived.naira ?? "0")}</p></div>
            <div className="flex gap-6 text-[11px] text-[#667085]"><div>Total Allocated<p className="text-[15px] font-semibold text-[#101828]">{naira(data?.totalAllocated.naira ?? "0")}</p></div><div>Salary Remaining<p className="text-[15px] font-semibold text-green-600">{naira(data?.partition.remaining.naira ?? "0")}</p></div></div>
          </div>
          <div className="mt-4 flex justify-between text-[11px] text-[#667085]"><span>Allocation progress: <b className="text-[#101828]">{pct}% of salary</b></span><span>{nextDate ? `Next expected salary (estimate): ${when(nextDate)}` : "Set your expected salary date in Settings"}</span></div>
          <div className="mt-2 h-3 rounded-full bg-[#E4E7EC]"><div className="h-3 rounded-full bg-[#33A6F6]" style={{ width: `${pct}%` }} /></div>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-2"><p className="text-[14px]">All Salary Rules</p>
          <div className="rounded-lg bg-[#F2F4F7] p-1 text-[12px]">{(["ALL", "ACTIVE", "PAUSED", "DRAFT"] as const).map((f) => <button key={f} onClick={() => setFilter(f)} className={`rounded-md px-3 py-1 ${filter === f ? "bg-white font-medium shadow-sm" : "text-[#667085]"}`}>{f === "ALL" ? "All" : f[0] + f.slice(1).toLowerCase()}</button>)}</div></div>
        {notice && <div className="mt-3"><ErrorText>{notice}</ErrorText></div>}

        {rules === null ? <p className="py-10 text-center text-sm text-[#667085]">Loading…</p> : shown.length === 0 ? (
          <div className="py-12 text-center"><p className="font-medium">No split rules {filter === "ALL" ? "created" : "here"}</p><p className="text-[13px] text-[#667085]">A rule tells PaySplit how much of each salary goes to a wallet or beneficiary.</p></div>
        ) : (
          <div className="mt-3 overflow-x-auto"><table className="w-full min-w-[720px] text-left text-[13px]"><thead className="text-[12px] text-[#667085]"><tr><th className="py-2 font-normal">Priority</th><th className="font-normal">Rule Name</th><th className="font-normal">Destination</th><th className="font-normal">Method</th><th className="font-normal">Status</th><th className="font-normal">Date Created</th><th className="text-right font-normal">Action</th></tr></thead><tbody>
            {shown.map((r) => (<tr key={r.id} className="border-t"><td className="py-3">{r.priority}</td><td>{r.name}</td><td>{r.destinationName} <span className="text-[11px] text-[#667085]">({r.destinationType === "WALLET" ? "wallet" : "beneficiary"})</span></td><td>{valueText(r)}</td>
              <td><span className={`rounded-full px-2 py-0.5 text-[11px] ${BADGE[r.status]}`}>{r.status[0] + r.status.slice(1).toLowerCase()}</span></td><td>{when(r.createdAt)}</td>
              <td className="space-x-3 text-right text-[12px]"><button onClick={() => setEditing(r)} className="text-[#344054]">Edit</button>{r.status === "ACTIVE" ? <button onClick={() => act(r.id, "pause")} className="text-[#33A6F6]">Pause</button> : <button onClick={() => act(r.id, "activate")} className="text-[#33A6F6]">{r.status === "PAUSED" ? "Resume" : "Activate"}</button>}<button onClick={() => act(r.id, "delete")} className="text-red-600">Delete</button></td></tr>))}</tbody></table></div>)}
      </div>

      {modal === "new" && <RuleModal preset={preset} taken={taken} onClose={() => setModal(null)} onSaved={async () => { await load(); reload(); }} />}
      {editing && <EditRuleModal rule={editing} onClose={() => setEditing(null)} onSaved={async () => { await load(); reload(); }} />}
      {modal === "run" && <RunNowModal onClose={() => setModal(null)} onDone={() => { load(); reload(); }} />}
    </main>
  );
}

export function RuleModal({ preset, taken, onClose, onSaved }: { preset: string | null; taken: Set<string>; onClose: () => void; onSaved: () => Promise<void> }) {
  const [name, setName] = useState(""); const [priority, setPriority] = useState("10");
  const [kind, setKind] = useState<"WALLET" | "BENEFICIARY">(preset?.startsWith("BENEFICIARY") ? "BENEFICIARY" : "WALLET");
  const [dest, setDest] = useState(preset?.split(":")[1] ?? "");
  const [method, setMethod] = useState<"FIXED" | "PERCENTAGE">("FIXED"); const [value, setValue] = useState("");
  const [lists, setLists] = useState<{ WALLET: { id: string; name: string }[]; BENEFICIARY: { id: string; name: string }[] }>({ WALLET: [], BENEFICIARY: [] });
  const [step, setStep] = useState<"form" | "review" | "saved">("form"); const [error, setError] = useState<string | null>(null); const [busy, setBusy] = useState(false);

  useEffect(() => { Promise.all([api("/api/wallets"), api("/api/beneficiaries")]).then(([w, b]) => setLists({ WALLET: w.data.wallets ?? [], BENEFICIARY: b.data.beneficiaries ?? [] })); }, []);
  const options = lists[kind].filter((d) => !taken.has(d.id) || d.id === dest); // one rule per destination
  const destName = lists[kind].find((d) => d.id === dest)?.name ?? "";

  function review() {
    setError(null);
    if (!name.trim()) return setError("Enter a rule name.");
    if (!dest) return setError(`Choose a ${kind === "WALLET" ? "wallet" : "beneficiary"}.`);
    if (!value.trim() || !/^\d+(\.\d{1,2})?$/.test(value.replace(/,/g, ""))) return setError(method === "FIXED" ? "Enter an amount, for example 30000." : "Enter a percentage, for example 10 or 12.5.");
    setStep("review");
  }
  async function save(activate: boolean) {
    setBusy(true); setError(null);
    const r = await api("/api/rules", { method: "POST", body: { name, destinationType: kind, destinationId: dest, method, value: value.replace(/,/g, ""), priority: Number(priority) } });
    if (!r.ok) { setBusy(false); setStep("form"); return setError(r.data.error ?? "Could not save the rule."); }
    if (activate) {
      const a = await api(`/api/rules/${r.data.rule.id}/activate`, { method: "POST", body: { confirm: true } });
      if (!a.ok) { await onSaved(); setBusy(false); setStep("saved"); return setError(`${a.data.error ?? "Could not activate."} The rule was saved as a draft.`); }
    }
    await onSaved(); onClose();
  }

  return (
    <Modal title={step === "review" ? "Review Split Rule" : "Create Split Rule"} onClose={onClose}>
      {step === "form" && (<div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-[1fr_140px]"><Field label="Rule Name *" htmlFor="r-name"><input id="r-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g Payment for rent" className={inputCls} autoFocus /></Field>
          <Field label="Priority (1 = first)" htmlFor="r-pri"><select id="r-pri" value={priority} onChange={(e) => setPriority(e.target.value)} className={inputCls}>{Array.from({ length: 10 }, (_, i) => <option key={i}>{i + 1}</option>)}</select></Field></div>
        <div><p className="mb-1.5 text-[12px] font-medium text-[#344054]">Destination Type *</p><div className="grid grid-cols-2 gap-3">{([["WALLET", "Move to Wallet", "Internal budget, savings account"], ["BENEFICIARY", "Send to Beneficiary", "External bank payout"]] as const).map(([k, t, s]) => (
          <button type="button" key={k} onClick={() => { setKind(k); setDest(""); }} className={`rounded-xl border p-3 text-left ${kind === k ? "border-[#101828]" : "border-[#E4E7EC]"}`}><span className="block text-[13px] font-medium">{t}</span><span className="block text-[11px] text-[#667085]">{s}</span></button>))}</div></div>
        <Field label={kind === "WALLET" ? "Select Wallet *" : "Select Beneficiary *"} htmlFor="r-dest"><select id="r-dest" value={dest} onChange={(e) => setDest(e.target.value)} className={inputCls}><option value="">Select…</option>{options.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></Field>
        {options.length === 0 && <p className="-mt-2 text-[12px] text-[#667085]">Nothing available. Every {kind === "WALLET" ? "wallet" : "beneficiary"} already has a rule, or none exists yet.</p>}
        <div><p className="mb-1.5 text-[12px] font-medium text-[#344054]">Allocation Method &amp; Value *</p>
          <div className="mb-2 inline-flex rounded-lg bg-[#F2F4F7] p-1 text-[12px]">{([["FIXED", "Fixed Amount (₦)"], ["PERCENTAGE", "Percentage (%)"]] as const).map(([m, l]) => <button type="button" key={m} onClick={() => setMethod(m)} className={`rounded-md px-3 py-1 ${method === m ? "bg-white font-medium shadow-sm" : "text-[#667085]"}`}>{l}</button>)}</div>
          <input aria-label="Allocation value" inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} placeholder={method === "FIXED" ? "e.g ₦30,000" : "e.g 10"} className={inputCls} /></div>
        {error && <ErrorText>{error}</ErrorText>}
        <button onClick={review} className={`${primaryBtn} w-full`}>Review rule</button></div>)}

      {step === "review" && (<div className="space-y-4">
        <dl className="divide-y rounded-xl border border-[#E4E7EC] text-[13px]">{[["Rule name", name], ["Destination", `${destName} (${kind === "WALLET" ? "wallet" : "beneficiary"})`], ["Allocation", method === "FIXED" ? `${naira(value.replace(/,/g, ""))} fixed` : `${value}% of each salary`], ["Priority", priority]].map(([k, v]) => <div key={k} className="flex justify-between p-3"><dt className="text-[#667085]">{k}</dt><dd className="font-medium">{v}</dd></div>)}</dl>
        <p className="text-[12px] text-[#667085]">Percentages use the full salary received. If there isn&rsquo;t enough left for a rule when its turn comes, it is skipped, never partly paid.</p>
        {error && <ErrorText>{error}</ErrorText>}
        <div className="grid gap-3 sm:grid-cols-3"><button disabled={busy} onClick={() => setStep("form")} className={outlineBtn}>Back</button><button disabled={busy} onClick={() => save(false)} className={outlineBtn}>Save as draft</button><button disabled={busy} onClick={() => save(true)} className={primaryBtn}>Activate Split Rule</button></div></div>)}

      {step === "saved" && (<div className="space-y-4">{error && <ErrorText>{error}</ErrorText>}<button onClick={onClose} className={`${primaryBtn} w-full`}>Close</button></div>)}
    </Modal>
  );
}

function RunNowModal({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [plan, setPlan] = useState<any>(undefined); const [result, setResult] = useState<any>(null); const [error, setError] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  useEffect(() => { api("/api/split/run-now").then((r) => (r.ok ? setPlan(r.data) : (setError(r.data.error ?? "Run Now isn't available yet."), setPlan(null)))); }, []);

  async function run() {
    setBusy(true); setError(null);
    const r = await api("/api/split/run-now", { method: "POST", body: { salaryPaymentId: plan.salaryPaymentId, confirm: true } });
    setBusy(false);
    if (!r.ok) return setError(r.data.error ?? "Could not run the split.");
    setResult(r.data); onDone();
  }
  const label = (s: string) => ({ ALLOCATED: "Done", PENDING: "Pending", SKIPPED_INSUFFICIENT_FUNDS: "Skipped: insufficient funds", FAILED: "Failed", WILL_ALLOCATE: "Will send", WILL_SKIP_INSUFFICIENT_FUNDS: "Will skip: insufficient funds" } as Record<string, string>)[s] ?? s;

  return (
    <Modal title={result ? "Split result" : "Run Now"} onClose={onClose}>
      {plan === undefined && !error && <p className="py-6 text-center text-sm text-[#667085]">Checking your funds…</p>}
      {error && <ErrorText>{error}</ErrorText>}
      {plan && !plan.available && !result && <p className="py-6 text-center text-[14px] text-[#667085]">{plan.message}</p>}
      {plan?.available && !result && (<div className="space-y-4">
        <p className="text-[13px] text-[#667085]">Unallocated salary available: <b className="text-[#101828]">{naira(plan.availableFunds.naira)}</b>. Rules that already paid out for this salary won&rsquo;t run again.</p>
        <ul className="divide-y rounded-xl border text-[13px]">{plan.allocations.map((a: any) => <li key={a.ruleId} className="flex justify-between p-3"><span>{a.priority}. {a.ruleName}<br /><small className="text-[#667085]">{label(a.outcome)}</small></span><b>{naira(a.requested.naira)}</b></li>)}</ul>
        <p className="text-[12px] text-[#667085]">Left in your salary account afterwards: {naira(plan.remainderAfter.naira)}</p>
        <button disabled={busy} onClick={run} className={`${primaryBtn} w-full`}>{busy ? "Running…" : "Confirm and run"}</button></div>)}
      {result && (<div className="space-y-4"><p className="text-[13px]">Overall: <b>{result.status.replace(/_/g, " ").toLowerCase()}</b></p>
        <ul className="divide-y rounded-xl border text-[13px]">{result.items.map((i: any) => <li key={i.id} className="flex justify-between p-3"><span>{i.ruleName}<br /><small className="text-[#667085]">{label(i.status)}</small></span><b>{naira(i.allocated.naira)}</b></li>)}</ul>
        <button onClick={onClose} className={`${primaryBtn} w-full`}>Done</button></div>)}
    </Modal>
  );
}

function EditRuleModal({ rule, onClose, onSaved }: { rule: Rule; onClose: () => void; onSaved: () => Promise<void> }) {
  const [name, setName] = useState(rule.name); const [priority, setPriority] = useState(String(rule.priority));
  const [method, setMethod] = useState(rule.method); const [value, setValue] = useState(rule.method === "FIXED" ? rule.value.naira! : rule.value.percent!);
  const [error, setError] = useState<string | null>(null); const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true); setError(null);
    const r = await api(`/api/rules/${rule.id}`, { method: "PATCH", body: { name, priority: Number(priority), method, value: value.replace(/,/g, "") } });
    setBusy(false);
    if (!r.ok) return setError(r.data.error ?? "Could not save the changes.");
    await onSaved(); onClose();
  }
  return (
    <Modal title="Reconfigure Rule" onClose={onClose}>
      <div className="space-y-4">
        <p className="text-[12px] text-[#667085]">Destination: <b className="text-[#101828]">{rule.destinationName}</b>. A destination keeps one rule, so you edit it here. Changes apply from the next split.</p>
        <div className="grid gap-4 sm:grid-cols-[1fr_140px]"><Field label="Rule Name" htmlFor="e-name"><input id="e-name" value={name} onChange={(e) => setName(e.target.value)} className={inputCls} /></Field>
          <Field label="Priority" htmlFor="e-pri"><select id="e-pri" value={priority} onChange={(e) => setPriority(e.target.value)} className={inputCls}>{Array.from({ length: 10 }, (_, i) => <option key={i}>{i + 1}</option>)}</select></Field></div>
        <div className="inline-flex rounded-lg bg-[#F2F4F7] p-1 text-[12px]">{([["FIXED", "Fixed Amount (₦)"], ["PERCENTAGE", "Percentage (%)"]] as const).map(([m, l]) => <button type="button" key={m} onClick={() => { setMethod(m); setValue(""); }} className={`rounded-md px-3 py-1 ${method === m ? "bg-white font-medium shadow-sm" : "text-[#667085]"}`}>{l}</button>)}</div>
        <input aria-label="Allocation value" inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} placeholder={method === "FIXED" ? "e.g 30000" : "e.g 10"} className={inputCls} />
        {error && <ErrorText>{error}</ErrorText>}
        <button disabled={busy} onClick={save} className={`${primaryBtn} w-full`}>{busy ? "Saving…" : "Save changes"}</button>
      </div>
    </Modal>
  );
}
