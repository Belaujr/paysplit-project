// Supported countries are configuration, not code scattered around (PRD 11.4). Add a row to support another country.
export interface Country { iso: string; name: string; dial: string; national: RegExp; trunkZero: boolean }
export const COUNTRIES: Country[] = [
  { iso: "NG", name: "Nigeria", dial: "+234", national: /^[789]\d{9}$/, trunkZero: true },
  { iso: "GH", name: "Ghana", dial: "+233", national: /^[235]\d{8}$/, trunkZero: true },
  { iso: "KE", name: "Kenya", dial: "+254", national: /^[17]\d{8}$/, trunkZero: true },
  { iso: "ZA", name: "South Africa", dial: "+27", national: /^[6-8]\d{8}$/, trunkZero: true },
  { iso: "GB", name: "United Kingdom", dial: "+44", national: /^7\d{9}$/, trunkZero: true },
  { iso: "US", name: "United States", dial: "+1", national: /^[2-9]\d{9}$/, trunkZero: false },
  { iso: "CA", name: "Canada", dial: "+1", national: /^[2-9]\d{9}$/, trunkZero: false },
];

/** "0803 456 7890", "803 456 7890" or "+234 803 456 7890" -> "+2348034567890". Returns null if it isn't a valid mobile number. */
export function normalizePhone(iso: string, input: string): string | null {
  const c = COUNTRIES.find((x) => x.iso === iso);
  if (!c) return null;
  let d = input.replace(/[\s\-().]/g, "");
  if (d.startsWith("+")) { if (!d.startsWith(c.dial)) return null; d = d.slice(c.dial.length); }
  else if (c.trunkZero && d.startsWith("0")) d = d.slice(1);
  return /^\d+$/.test(d) && c.national.test(d) ? c.dial + d : null;
}
