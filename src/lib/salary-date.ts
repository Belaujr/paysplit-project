/**
 * The next expected salary date for a day-of-month (1-31), on or after `from` (FR-08).
 * If the month is too short (e.g. day 31 in June) the last day of that month is used.
 * This is only an ESTIMATE: it never triggers a split. Returns "YYYY-MM-DD" (Nigeria is UTC+1, no daylight saving).
 */
export function nextExpectedSalaryDate(day: number, from: Date = new Date()): string {
  if (!Number.isInteger(day) || day < 1 || day > 31) throw new Error("Day must be between 1 and 31");
  const local = new Date(from.getTime() + 3600_000); // shift to Lagos time, then read the UTC fields
  const y = local.getUTCFullYear(), m = local.getUTCMonth(), today = local.getUTCDate();

  const dateIn = (year: number, month: number) => {
    const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    return new Date(Date.UTC(year, month, Math.min(day, lastDay)));
  };
  let next = dateIn(y, m);
  if (next.getUTCDate() < today) next = dateIn(m === 11 ? y + 1 : y, (m + 1) % 12);
  return next.toISOString().slice(0, 10);
}
