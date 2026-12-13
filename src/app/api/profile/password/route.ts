import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireUser, readCookie, SESSION_COOKIE } from "@/lib/session";
import { ApiError, parseBody, route } from "@/lib/api";
import { audit } from "@/lib/audit";
import { validatePassword } from "@/lib/auth-crypto";
import { changePassword } from "@/lib/auth-service";

export const runtime = "nodejs";
const Body = z.object({ currentPassword: z.string().min(1), newPassword: z.string(), confirmPassword: z.string() });

export const POST = route(async (req) => {
  const u = await requireUser(req);
  const b = await parseBody(req, Body);
  const problems = validatePassword(b.newPassword);
  if (problems.length) throw new ApiError("The new password is too weak.", 400, { requirements: problems });
  if (b.newPassword !== b.confirmPassword) throw new ApiError("The new passwords do not match.", 400);
  if (b.newPassword === b.currentPassword) throw new ApiError("Choose a password different from your current one.", 400);

  const r = await changePassword(prisma, { userId: u.id, currentPassword: b.currentPassword, newPassword: b.newPassword, keepToken: readCookie(req, SESSION_COOKIE) });
  if (r === "LOCKED") throw new ApiError("Too many attempts. Try again in 15 minutes.", 429);
  if (r === "WRONG") throw new ApiError("Your current password is incorrect.", 403);
  if (u.isAdmin) await audit(prisma, u.id, "ADMIN_PASSWORD_CHANGE", { type: "User", id: u.id });
  return { ok: true, message: "Password updated. Other devices have been signed out." };
});
