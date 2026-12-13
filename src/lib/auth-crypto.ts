import crypto from "crypto";
import bcrypt from "bcryptjs";

function secret(): string {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 32) throw new Error("AUTH_SECRET must be set (at least 32 characters)");
  return s;
}

// ---------- passwords ----------
export function validatePassword(pw: string): string[] {
  const problems: string[] = [];
  if (pw.length < 8) problems.push("At least 8 characters");
  if (pw.length > 72) problems.push("At most 72 characters"); // bcrypt ignores anything after 72 bytes
  if (!/[a-z]/.test(pw)) problems.push("One lowercase letter");
  if (!/[A-Z]/.test(pw)) problems.push("One uppercase letter");
  if (!/[0-9]/.test(pw)) problems.push("One number");
  return problems;
}
export const hashPassword = (pw: string) => bcrypt.hash(pw, 12);
export const verifyPassword = (pw: string, hash: string) => bcrypt.compare(pw, hash);
// Compared against when the email doesn't exist, so "no such user" takes as long as "wrong password".
export const DUMMY_HASH = bcrypt.hashSync("dummy-password-for-timing", 12);

// ---------- email codes ----------
export function generateCode(): string {
  return crypto.randomInt(0, 1_000_000).toString().padStart(6, "0");
}
export function hashCode(userId: string, code: string): string {
  return crypto.createHmac("sha256", secret()).update(`${userId}:${code}`).digest("hex");
}
export function codeMatches(userId: string, code: string, storedHash: string): boolean {
  const a = Buffer.from(hashCode(userId, code));
  const b = Buffer.from(storedHash);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// ---------- session tokens ----------
export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString("base64url");
}
export function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}
