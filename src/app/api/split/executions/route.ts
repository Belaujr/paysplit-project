import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { route } from "@/lib/api";
import { executionView } from "@/lib/execution-view";

export const runtime = "nodejs";

export const GET = route(async (req) => {
  const user = await requireUser(req);
  const executions = await prisma.splitExecution.findMany({
    where: { userId: user.id },
    include: { items: { include: { payout: true } } },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  return { executions: executions.map(executionView) };
});
