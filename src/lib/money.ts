// Money helpers. Everything inside the app is BigInt kobo; these convert at the edges (API input/output).

/** "1500", "1500.5", 1500.50 -> 150050n. Rejects more than 2 decimals, negatives, zero and junk. */
export function nairaToKobo(input: string | number): bigint {
  const s = (typeof input === "number" ? String(input) : input).trim();
  if (!/^\d{1,12}(\.\d{1,2})?$/.test(s)) throw new Error("Invalid amount");
  const [whole, frac = ""] = s.split(".");
  const kobo = BigInt(whole) * 100n + BigInt(frac.padEnd(2, "0"));
  if (kobo <= 0n) throw new Error("Amount must be greater than zero");
  return kobo;
}

/** 12.5 -> 1250n basis points (100% = 10000n). Valid range: 0.01% to 100%. */
export function percentToBps(input: string | number): bigint {
  const s = (typeof input === "number" ? String(input) : input).trim();
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(s)) throw new Error("Invalid percentage");
  const [whole, frac = ""] = s.split(".");
  const bps = BigInt(whole) * 100n + BigInt(frac.padEnd(2, "0"));
  if (bps <= 0n || bps > 10_000n) throw new Error("Percentage must be between 0.01 and 100");
  return bps;
}

export function formatKobo(kobo: bigint): string {
  const negative = kobo < 0n;
  const abs = negative ? -kobo : kobo;
  return `${negative ? "-" : ""}${abs / 100n}.${(abs % 100n).toString().padStart(2, "0")}`;
}

export function formatBps(bps: bigint): string {
  return `${bps / 100n}.${(bps % 100n).toString().padStart(2, "0")}`;
}

/** API shape for an amount: exact kobo as a string (JSON can't carry BigInt) plus a ready-to-display naira string. */
export const money = (kobo: bigint) => ({ kobo: kobo.toString(), naira: formatKobo(kobo) });

/** JSON.stringify can't handle BigInt; turn them into strings. */
export function jsonSafe<T>(value: T): unknown {
  return JSON.parse(JSON.stringify(value, (_k, v) => (typeof v === "bigint" ? v.toString() : v)));
}
