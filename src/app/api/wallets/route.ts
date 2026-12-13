import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { ApiError, parseBody, route, toKobo } from "@/lib/api";
import { WALLET_CATEGORIES, createWallet, listWallets } from "@/lib/wallet-service";

export const runtime = "nodejs";

const Body = z.object({
  name: z.string().trim().min(1).max(60),
  category: z.enum(WALLET_CATEGORIES),
  targetAmount: z.union([z.string(), z.number()]).nullish(), // optional, in naira
  description: z.string().trim().max(200).nullish(),
});

export const GET = route(async (req) => {
  const user = await requireUser(req);
  return { wallets: await listWallets(prisma, user.id) };
});

export const POST = route(async (req) => {
  const user = await requireUser(req);
  const body = await parseBody(req, Body);
  const wallet = await createWallet(prisma, {
    userId: user.id, name: body.name, category: body.category, description: body.description,
    targetAmount: body.targetAmount != null && body.targetAmount !== "" ? toKobo(body.targetAmount) : null,
  });
  // The screen decides between "Save Wallet" and "Save Wallet and Create Split Rule" using this id.
  return Response.json({ wallet }, { status: 201 });
});
