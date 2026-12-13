import { isDemo } from "./demo";

/** Sends an email through Resend (https://resend.com). With no RESEND_API_KEY it prints to the terminal instead,
 *  which is what you want during development. */
export async function sendEmail(to: string, subject: string, html: string): Promise<void> {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    // In production, verification codes and reset links must never end up in server logs. Fail loudly instead.
    if (process.env.NODE_ENV === "production" && !isDemo()) throw new Error("Email is not configured: set RESEND_API_KEY");
    console.log(`\n[email -> ${to}] ${subject}\n${html.replace(/<[^>]+>/g, " ")}\n`);
    return;
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: process.env.EMAIL_FROM ?? "PaySplit <onboarding@resend.dev>", to, subject, html }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`Email provider error ${res.status}`);
}
