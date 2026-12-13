import { formatKobo } from "./money";

export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
/** ₦1,500.50 from kobo. */
export const ngn = (kobo: bigint) => {
  const [whole, frac] = formatKobo(kobo).split(".");
  return "₦" + whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + "." + frac; // commas go in the whole part only
};
export type Mail = { subject: string; html: string };

// Names, beneficiary names and rule names are typed by users, so everything is escaped before it goes into HTML.
const wrap = (title: string, body: string) =>
  `<div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;margin:auto;color:#101828"><h2 style="font-size:20px">${esc(title)}</h2>${body}<p style="color:#667085;font-size:12px;margin-top:28px">PaySplit. You can switch optional emails off in Settings. Security and account emails are always sent.</p></div>`;
const p = (t: string) => `<p style="font-size:14px;line-height:1.5">${t}</p>`;

export const welcome = (first: string): Mail => ({ subject: "Welcome to PaySplit", html: wrap(`Welcome, ${first}`, p("Your email is verified. Next, complete identity verification so PaySplit can set up your salary account and start splitting your salary.")) });

export function kycResult(first: string, status: "APPROVED" | "PENDING_REVIEW" | "ACTION_REQUIRED" | "REJECTED"): Mail {
  const m = {
    APPROVED: ["Your identity is verified", "You're verified. Your dedicated salary account is being set up. Complete your setup checklist to start splitting your salary."],
    PENDING_REVIEW: ["Your verification is under review", "We're reviewing your details. You can keep setting up wallets and rules, but money can't move until you're approved."],
    ACTION_REQUIRED: ["Your verification needs attention", "Your last verification attempt didn't complete. Open PaySplit and try again."],
    REJECTED: ["We couldn't verify your identity", "Please contact support so we can help you."],
  }[status];
  return { subject: m[0], html: wrap(m[0], p(`Hi ${esc(first)},`) + p(m[1])) };
}

export const salaryReceived = (first: string, amount: bigint): Mail => ({ subject: `Salary received: ${ngn(amount)}`, html: wrap("Salary received", p(`Hi ${esc(first)},`) + p(`Your salary of <b>${ngn(amount)}</b> has arrived in your PaySplit account. Your active rules will now run in priority order.`)) });

export const transferReceipt = (first: string, amount: bigint, to: string, ref: string, when: string): Mail => ({ subject: `Receipt: ${ngn(amount)} sent to ${to}`, html: wrap("Transfer receipt", p(`Hi ${esc(first)},`) + p(`<b>${ngn(amount)}</b> was sent to <b>${esc(to)}</b>.`) + p(`Reference: ${esc(ref)}<br>Date: ${esc(when)}`)) });

export const failedTransfer = (first: string, amount: bigint, to: string): Mail => ({ subject: `A transfer to ${to} didn't go through`, html: wrap("Transfer didn't complete", p(`Hi ${esc(first)},`) + p(`The transfer of <b>${ngn(amount)}</b> to <b>${esc(to)}</b> did not complete. The money has been returned to your salary account. You can run the rule again from Split Rules.`)) });

export interface Summary { salary: bigint; toWallets: bigint; toBeneficiaries: bigint; skipped: number; failed: number }
export const monthlySummary = (first: string, month: string, s: Summary): Mail => ({ subject: `Your PaySplit summary for ${month}`, html: wrap(`Your ${esc(month)} summary`, p(`Hi ${esc(first)},`) +
  `<table style="font-size:14px;width:100%;border-collapse:collapse">${[["Salary received", ngn(s.salary)], ["Moved to wallets", ngn(s.toWallets)], ["Sent to beneficiaries", ngn(s.toBeneficiaries)], ["Rules skipped (not enough funds)", String(s.skipped)], ["Transfers that failed", String(s.failed)]].map(([k, v]) => `<tr><td style="padding:6px 0;color:#667085">${k}</td><td style="text-align:right"><b>${v}</b></td></tr>`).join("")}</table>`) });

export const passwordReset = (first: string, link: string): Mail => ({ subject: "Reset your PaySplit password", html: wrap("Reset your password", p(`Hi ${esc(first)},`) + p(`Use the button below to choose a new password. The link works once and expires in 30 minutes.`) + `<p><a href="${esc(link)}" style="background:#33A6F6;color:#fff;padding:12px 20px;border-radius:10px;text-decoration:none;display:inline-block">Reset password</a></p>` + p("If you didn't ask for this, ignore this email. Your password stays the same.")) });

export const passwordChanged = (first: string): Mail => ({ subject: "Your PaySplit password was changed", html: wrap("Password changed", p(`Hi ${esc(first)},`) + p("Your password was just changed and other devices were signed out. If this wasn't you, reset your password right away and contact support.")) });
