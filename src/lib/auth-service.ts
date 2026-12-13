import { Prisma, PrismaClient } from "@prisma/client";
import {
  DUMMY_HASH, codeMatches, generateCode, generateSessionToken, hashCode, hashPassword, hashToken, verifyPassword,
} from "./auth-crypto";
import { isDemo } from "./demo";
import { sendEmail } from "./email";
import { passwordReset } from "./email-templates";
import { notifyPasswordChanged, notifyWelcome } from "./notification-service";

const CODE_TTL_MS = 15 * 60_000;
const MAX_CODE_ATTEMPTS = 5;
const MAX_CODES_PER_WINDOW = 3; // resend limit: 3 codes per 15 minutes
const MAX_FAILED_LOGINS = 5;
const LOCK_MS = 15 * 60_000;
export const SESSION_TTL_SECONDS = 7 * 24 * 3600;
export const REMEMBER_TTL_SECONDS = 30 * 24 * 3600; // the "Remember for 30 days" checkbox

/** Creates and emails a fresh code. Returns false if the user asked for too many recently. */
async function issueVerificationCode(prisma: PrismaClient, user: { id: string; email: string; firstName: string }) {
  const since = new Date(Date.now() - CODE_TTL_MS);
  const recent = await prisma.emailVerification.count({ where: { userId: user.id, createdAt: { gte: since } } });
  if (recent >= MAX_CODES_PER_WINDOW) return null;

  await prisma.emailVerification.updateMany({ where: { userId: user.id, usedAt: null }, data: { usedAt: new Date() } }); // old codes die
  const code = generateCode();
  await prisma.emailVerification.create({
    data: { userId: user.id, codeHash: hashCode(user.id, code), expiresAt: new Date(Date.now() + CODE_TTL_MS) },
  });
  await sendEmail(
    user.email,
    "Verify your PaySplit email",
    `<p>Hi ${escapeHtml(user.firstName)},</p><p>Your PaySplit verification code is <b>${code}</b>. It expires in 15 minutes.</p><p>If you didn't sign up, ignore this email.</p>`
  );
  return code;
}

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

/**
 * Always looks the same to the caller whether or not the email already exists (no account enumeration).
 *  - new email            -> create user, send code
 *  - existing UNVERIFIED  -> replace password/name with the new registration, send code
 *      (otherwise someone could pre-register your email with their password and keep it after you verify)
 *  - existing VERIFIED    -> do nothing
 */
export async function registerUser(
  prisma: PrismaClient,
  input: { firstName: string; lastName: string; email: string; password: string }
): Promise<{ demoCode?: string }> {
  const email = input.email.trim().toLowerCase();
  const passwordHash = await hashPassword(input.password);

  let user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    try {
      user = await prisma.user.create({
        data: { email, passwordHash, firstName: input.firstName.trim(), lastName: input.lastName.trim() },
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
        user = await prisma.user.findUnique({ where: { email } }); // lost a race with another registration
      } else throw e;
    }
  } else if (!user.emailVerified) {
    user = await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash, firstName: input.firstName.trim(), lastName: input.lastName.trim() },
    });
  }
  if (user && !user.emailVerified) {
    const code = await issueVerificationCode(prisma, user);
    if (isDemo() && code) return { demoCode: code };
  }
  return {};
}

export async function resendVerification(prisma: PrismaClient, emailRaw: string): Promise<{ demoCode?: string }> {
  const user = await prisma.user.findUnique({ where: { email: emailRaw.trim().toLowerCase() } });
  if (user && !user.emailVerified) {
    const code = await issueVerificationCode(prisma, user);
    if (isDemo() && code) return { demoCode: code };
  }
  return {};
}

/** One generic failure for every problem, so attackers learn nothing. */
export async function verifyEmailCode(prisma: PrismaClient, emailRaw: string, code: string): Promise<boolean> {
  const user = await prisma.user.findUnique({ where: { email: emailRaw.trim().toLowerCase() } });
  if (!user || user.emailVerified) return false;

  const row = await prisma.emailVerification.findFirst({
    where: { userId: user.id, usedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: "desc" },
  });
  if (!row) return false;

  // Atomically count this attempt; if the limit was already reached, nothing is updated.
  const counted = await prisma.emailVerification.updateMany({
    where: { id: row.id, attempts: { lt: MAX_CODE_ATTEMPTS } },
    data: { attempts: { increment: 1 } },
  });
  if (counted.count === 0) return false;
  if (!codeMatches(user.id, code, row.codeHash)) return false;

  await prisma.$transaction([
    prisma.emailVerification.update({ where: { id: row.id }, data: { usedAt: new Date() } }),
    prisma.user.update({ where: { id: user.id }, data: { emailVerified: true } }),
  ]);
  await notifyWelcome(prisma, user.id);
  return true;
}

export type LoginResult =
  | { ok: true; token: string; maxAge: number; user: { id: string; firstName: string; isAdmin: boolean } }
  | { ok: false; reason: "INVALID" | "LOCKED" | "EMAIL_NOT_VERIFIED" };

export async function loginUser(prisma: PrismaClient, emailRaw: string, password: string, remember = false): Promise<LoginResult> {
  const user = await prisma.user.findUnique({ where: { email: emailRaw.trim().toLowerCase() } });
  const passwordOk = await verifyPassword(password, user?.passwordHash ?? DUMMY_HASH); // always do the slow compare

  if (user?.lockedUntil && user.lockedUntil > new Date()) return { ok: false, reason: "LOCKED" };

  if (!user || !passwordOk) {
    if (user) {
      const failed = user.failedLoginCount + 1;
      await prisma.user.update({
        where: { id: user.id },
        data: failed >= MAX_FAILED_LOGINS
          ? { failedLoginCount: 0, lockedUntil: new Date(Date.now() + LOCK_MS) }
          : { failedLoginCount: failed },
      });
    }
    return { ok: false, reason: "INVALID" };
  }

  if (user.failedLoginCount > 0 || user.lockedUntil) {
    await prisma.user.update({ where: { id: user.id }, data: { failedLoginCount: 0, lockedUntil: null } });
  }
  if (!user.emailVerified) return { ok: false, reason: "EMAIL_NOT_VERIFIED" };

  const token = generateSessionToken();
  const maxAge = remember ? REMEMBER_TTL_SECONDS : SESSION_TTL_SECONDS;
  await prisma.session.create({
    data: { userId: user.id, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + maxAge * 1000) },
  });
  return { ok: true, token, maxAge, user: { id: user.id, firstName: user.firstName, isAdmin: user.isAdmin } };
}

export async function getUserByToken(prisma: PrismaClient, token: string) {
  const session = await prisma.session.findUnique({ where: { tokenHash: hashToken(token) } });
  if (!session || session.expiresAt < new Date()) return null;
  return prisma.user.findUnique({ where: { id: session.userId } });
}

export async function logout(prisma: PrismaClient, token: string) {
  await prisma.session.deleteMany({ where: { tokenHash: hashToken(token) } });
}

/** Re-checks the user's password for sensitive actions. Wrong guesses count toward the same lockout as login. */
export async function verifyCurrentPassword(prisma: PrismaClient, userId: string, password: string): Promise<"OK" | "WRONG" | "LOCKED"> {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  if (user.lockedUntil && user.lockedUntil > new Date()) return "LOCKED";
  if (await verifyPassword(password, user.passwordHash)) {
    if (user.failedLoginCount > 0) await prisma.user.update({ where: { id: userId }, data: { failedLoginCount: 0 } });
    return "OK";
  }
  const failed = user.failedLoginCount + 1;
  await prisma.user.update({ where: { id: userId }, data: failed >= MAX_FAILED_LOGINS ? { failedLoginCount: 0, lockedUntil: new Date(Date.now() + LOCK_MS) } : { failedLoginCount: failed } });
  return "WRONG";
}

/** Changes the password and signs out every OTHER device, keeping the one making the change. */
export async function changePassword(prisma: PrismaClient, input: { userId: string; currentPassword: string; newPassword: string; keepToken: string | null }) {
  const r = await verifyCurrentPassword(prisma, input.userId, input.currentPassword);
  if (r !== "OK") return r;
  const passwordHash = await hashPassword(input.newPassword);
  await prisma.$transaction([
    prisma.user.update({ where: { id: input.userId }, data: { passwordHash, passwordChangedAt: new Date() } }),
    prisma.session.deleteMany({ where: { userId: input.userId, ...(input.keepToken && { tokenHash: { not: hashToken(input.keepToken) } }) } }),
  ]);
  await notifyPasswordChanged(prisma, input.userId);
  return "OK" as const;
}

const RESET_TTL_MS = 30 * 60_000, MAX_RESETS_PER_HOUR = 3;

/** Same quiet answer whether or not the email exists. Sends a one-time link that expires in 30 minutes. */
export async function requestPasswordReset(prisma: PrismaClient, emailRaw: string): Promise<{ demoLink?: string }> {
  const user = await prisma.user.findUnique({ where: { email: emailRaw.trim().toLowerCase() } });
  if (!user || !user.emailVerified) return {};
  const recent = await prisma.passwordReset.count({ where: { userId: user.id, createdAt: { gte: new Date(Date.now() - 3600_000) } } });
  if (recent >= MAX_RESETS_PER_HOUR) return {};
  const token = generateSessionToken();
  await prisma.passwordReset.create({ data: { userId: user.id, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + RESET_TTL_MS) } });
  const link = `${process.env.APP_URL ?? "http://localhost:3000"}/reset-password?token=${token}`;
  const mail = passwordReset(user.firstName, link);
  await sendEmail(user.email, mail.subject, mail.html);
  return isDemo() ? { demoLink: link } : {};
}

/** Sets the new password, ends EVERY session, clears any lockout, and uses the link up. */
export async function resetPassword(prisma: PrismaClient, token: string, newPassword: string): Promise<{ ok: true; isAdmin: boolean } | { ok: false }> {
  const row = await prisma.passwordReset.findUnique({ where: { tokenHash: hashToken(token) } });
  if (!row || row.usedAt || row.expiresAt < new Date()) return { ok: false };
  const passwordHash = await hashPassword(newPassword);
  const claimed = await prisma.passwordReset.updateMany({ where: { id: row.id, usedAt: null }, data: { usedAt: new Date() } }); // only one request can win
  if (claimed.count === 0) return { ok: false };
  const user = await prisma.user.update({ where: { id: row.userId }, data: { passwordHash, passwordChangedAt: new Date(), failedLoginCount: 0, lockedUntil: null } });
  await prisma.session.deleteMany({ where: { userId: row.userId } });
  await prisma.passwordReset.updateMany({ where: { userId: row.userId, usedAt: null }, data: { usedAt: new Date() } });
  await notifyPasswordChanged(prisma, row.userId);
  return { ok: true, isAdmin: user.isAdmin };
}
