import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { parseBody, route } from "@/lib/api";
import { resolvePrefs } from "@/lib/notification-prefs";

export const runtime = "nodejs";
const Body = z.object({ salaryReceived: z.boolean(), transferReceipt: z.boolean(), failedTransfer: z.boolean(), monthlySummary: z.boolean() });

/** Only optional emails can be switched off. Notification choices never change how money moves. */
export const PUT = route(async (req) => {
  const u = await requireUser(req);
  const prefs = await parseBody(req, Body);
  await prisma.user.update({ where: { id: u.id }, data: { emailPrefs: prefs } });
  return { notifications: resolvePrefs(prefs) };
});
