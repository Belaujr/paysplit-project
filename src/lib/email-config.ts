// Decides how to talk to the SMTP server from environment variables. Pure, so it can be tested without sending anything.
export interface SmtpSettings {
  host: string;
  port: number;
  secure: boolean;
  requireTLS: boolean;
  user: string;
  pass: string;
  from: string;
}

/** Returns null when SMTP isn't configured (SMTP_HOST empty). Throws a clear message when it is half-configured.
 *  Port 465 = SSL from the first byte. Port 587 = starts plain, then upgrades with STARTTLS. */
export function smtpSettings(
  env: Record<string, string | undefined>,
): SmtpSettings | null {
  const host = env.SMTP_HOST?.trim();
  if (!host) return null;
  const user = env.SMTP_USER?.trim(),
    pass = env.SMTP_PASS,
    from = env.EMAIL_FROM?.trim();
  if (!user || !pass)
    throw new Error(
      "SMTP is half set up: SMTP_USER and SMTP_PASS are both required",
    );
  if (!from)
    throw new Error(
      "SMTP needs EMAIL_FROM set to an address on your verified sending domain, e.g. PaySplit <no-reply@yourdomain.com>",
    );
  const port = Number(env.SMTP_PORT || 587);
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw new Error(`SMTP_PORT is not a valid port: ${env.SMTP_PORT}`);
  return {
    host,
    port,
    secure: port === 465,
    requireTLS: port !== 465,
    user,
    pass,
    from,
  };
}
