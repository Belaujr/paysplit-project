import nodemailer, { type Transporter } from "nodemailer";
import { isDemo } from "./demo";
import { smtpSettings } from "./email-config";

let transporter: Transporter | null = null;

/**
 * Sends one email. Order of preference:
 *  1. SMTP (SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, EMAIL_FROM), e.g. ZeptoMail
 *  2. Resend (RESEND_API_KEY)
 *  3. Nothing configured: printed to the terminal in development; refused in production (so codes never reach server logs),
 *     except in demo mode, where the screens show the codes instead.
 */
export async function sendEmail(
  to: string,
  subject: string,
  html: string,
): Promise<void> {
  const smtp = smtpSettings(process.env);
  if (smtp) {
    transporter ??= nodemailer.createTransport({
      host: smtp.host,
      port: smtp.port,
      secure: smtp.secure,
      requireTLS: smtp.requireTLS,
      auth: { user: smtp.user, pass: smtp.pass },
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
    });
    await transporter.sendMail({ from: smtp.from, to, subject, html });
    return;
  }

  const key = process.env.RESEND_API_KEY;
  if (key) {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM ?? "PaySplit <onboarding@resend.dev>",
        to,
        subject,
        html,
      }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) throw new Error(`Email provider error ${res.status}`);
    return;
  }

  if (process.env.NODE_ENV === "production" && !isDemo())
    throw new Error(
      "Email is not configured: set SMTP_HOST (or RESEND_API_KEY)",
    );
  console.log(
    `\n[email -> ${to}] ${subject}\n${html.replace(/<[^>]+>/g, " ")}\n`,
  );
}
