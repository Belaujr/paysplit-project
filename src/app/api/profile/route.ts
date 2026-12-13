import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { ApiError, parseBody, route } from "@/lib/api";
import { audit } from "@/lib/audit";
import { isDemo } from "@/lib/demo";
import { verifyCurrentPassword } from "@/lib/auth-service";
import { normalizePhone } from "@/lib/countries";
import { resolvePrefs } from "@/lib/notification-prefs";
import { nextExpectedSalaryDate } from "@/lib/salary-date";

export const runtime = "nodejs";

async function view(id: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id } });
  return {
    id: user.id, accountRef: `USER${user.id.slice(-7).toUpperCase()}`, firstName: user.firstName, lastName: user.lastName, email: user.email, emailVerified: user.emailVerified,
    country: user.country, phone: user.phone, kycStatus: user.kycStatus, createdAt: user.createdAt, isAdmin: user.isAdmin, passwordChangedAt: user.passwordChangedAt,
    expectedSalaryDay: user.expectedSalaryDay, nextExpectedSalaryDate: user.expectedSalaryDay ? nextExpectedSalaryDate(user.expectedSalaryDay) : null,
    notifications: resolvePrefs(user.emailPrefs),
    demo: isDemo(),
  };
}

export const GET = route(async (req) => ({ profile: await view((await requireUser(req)).id) }));

const Patch = z.object({
  firstName: z.string().trim().min(1).max(60).optional(),
  lastName: z.string().trim().min(1).max(60).optional(),
  phone: z.string().min(5).max(30).optional(),
  currentPassword: z.string().optional(), // required only when the phone number changes
});

/** Names change freely. A new phone number is a sensitive change, so it needs the current password (FR-25). */
export const PATCH = route(async (req) => {
  const u = await requireUser(req);
  const b = await parseBody(req, Patch);
  const data: { firstName?: string; lastName?: string; phone?: string } = {};
  if (b.firstName) data.firstName = b.firstName;
  if (b.lastName) data.lastName = b.lastName;
  if (b.phone) {
    // Customers have a country (set in verification). Admins don't, so they enter the full international number.
    const compact = b.phone.replace(/[\s\-()]/g, "");
    const phone = u.country ? normalizePhone(u.country, b.phone) : /^\+[1-9]\d{7,14}$/.test(compact) ? compact : null;
    if (!phone) throw new ApiError("Enter a valid mobile number for your country.", 400);
    if (phone !== u.phone) {
      if (!b.currentPassword) throw new ApiError("Enter your password to change your phone number.", 400, { code: "PASSWORD_REQUIRED" });
      const r = await verifyCurrentPassword(prisma, u.id, b.currentPassword);
      if (r === "LOCKED") throw new ApiError("Too many attempts. Try again in 15 minutes.", 429);
      if (r === "WRONG") throw new ApiError("Your password is incorrect.", 403);
      data.phone = phone;
    }
  }
  await prisma.user.update({ where: { id: u.id }, data });
  if (u.isAdmin) await audit(prisma, u.id, "ADMIN_PROFILE_UPDATE", { type: "User", id: u.id }, { fields: Object.keys(data) });
  return { profile: await view(u.id) };
});
