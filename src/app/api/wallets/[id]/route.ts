import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { parseBody, route, toKobo } from "@/lib/api";
import { WALLET_CATEGORIES, archiveWallet, getWalletDetail, updateWallet } from "@/lib/wallet-service";

export const runtime = "nodejs";

const Patch = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  category: z.enum(WALLET_CATEGORIES).optional(),
  targetAmount: z.union([z.string(), z.number()]).nullable().optional(), // null or "" removes the target
  description: z.string().trim().max(200).nullable().optional(),
});

export const GET = route<{ id: string }>(async (req, { params }) => {
  const user = await requireUser(req);
  return { wallet: await getWalletDetail(prisma, user.id, (await params).id) };
});

export const PATCH = route<{ id: string }>(async (req, { params }) => {
  const user = await requireUser(req);
  const body = await parseBody(req, Patch);
  const targetAmount = body.targetAmount === undefined ? undefined : body.targetAmount === null || body.targetAmount === "" ? null : toKobo(body.targetAmount);
  return { wallet: await updateWallet(prisma, user.id, (await params).id, { ...body, targetAmount }) };
});

export const DELETE = route<{ id: string }>(async (req, { params }) => {
  const user = await requireUser(req);
  return archiveWallet(prisma, user.id, (await params).id);
});
