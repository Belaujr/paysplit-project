import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { route } from "@/lib/api";
import { getTransaction } from "@/lib/transaction-service";

export const runtime = "nodejs";

export const GET = route<{ id: string }>(async (req, { params }) => {
  const user = await requireUser(req);
  return { transaction: await getTransaction(prisma, user.id, (await params).id) };
});
