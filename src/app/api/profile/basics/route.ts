import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { ApiError, parseBody, route } from "@/lib/api";
import { COUNTRIES, normalizePhone } from "@/lib/countries";

export const runtime = "nodejs";
const Body = z.object({ country: z.string().length(2), phone: z.string().min(5).max(30) });

/** Profile basics (FR-03): country and a phone number validated for that country. */
export const PUT = route(async (req) => {
  const user = await requireUser(req);
  const { country, phone } = await parseBody(req, Body);
  const c = COUNTRIES.find((x) => x.iso === country);
  if (!c) throw new ApiError("That country isn't supported yet.", 400);
  const normalized = normalizePhone(country, phone);
  if (!normalized) throw new ApiError(`Enter a valid ${c.name} mobile number.`, 400);
  await prisma.user.update({ where: { id: user.id }, data: { country, phone: normalized } });
  return { country, phone: normalized };
});
