import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { ApiError, route } from "@/lib/api";
import { executionDetailView } from "@/lib/execution-view";

export const runtime = "nodejs";

export const GET = route<{ id: string }>(async (req, { params }) => {
  const user = await requireUser(req);
  const e = await prisma.splitExecution.findFirst({
    where: { id: (await params).id, userId: user.id },
    include: { items: { include: { payout: true } } },
  });
  if (!e) throw new ApiError("Split not found.", 404);
  return { execution: executionDetailView(e) };
});
