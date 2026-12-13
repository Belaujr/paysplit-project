/** The reference users see, e.g. PAY-20261210-A1B2C3. Derived from the transaction, so it never changes. */
export const displayRef = (tx: { id: string; createdAt: Date }) =>
  `PAY-${tx.createdAt.toISOString().slice(0, 10).replace(/-/g, "")}-${tx.id.slice(-6).toUpperCase()}`;

/** CSV cells starting with = + - @ can run as formulas in Excel, so text columns get a leading quote. */
export const cell = (v: string, text = true) => {
  const s = text && /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
