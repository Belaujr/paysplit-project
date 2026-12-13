// Optional email notifications (FR-24). Security, verification and legal emails are mandatory and are NOT listed here:
// they are always sent, whatever the user chooses.
export const PREF_KEYS = ["salaryReceived", "transferReceipt", "failedTransfer", "monthlySummary"] as const;
export type PrefKey = (typeof PREF_KEYS)[number];
export type Prefs = Record<PrefKey, boolean>;

export const PREF_LABELS: Record<PrefKey, { title: string; hint: string }> = {
  salaryReceived: { title: "Salary received", hint: "When your salary lands in your PaySplit account" },
  transferReceipt: { title: "Receipt for each successful transfer", hint: "After money reaches a beneficiary" },
  failedTransfer: { title: "Failed transfer alerts", hint: "If a transfer to a beneficiary doesn't go through" },
  monthlySummary: { title: "Monthly split summary", hint: "A recap of what was split each month" },
};

/** Everything defaults to ON. Unknown or malformed stored values are ignored, so bad data can never switch things off by accident. */
export function resolvePrefs(stored: unknown): Prefs {
  const s = stored && typeof stored === "object" ? (stored as Record<string, unknown>) : {};
  return Object.fromEntries(PREF_KEYS.map((k) => [k, typeof s[k] === "boolean" ? s[k] : true])) as Prefs;
}
