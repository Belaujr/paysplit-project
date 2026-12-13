import { Prisma, PrismaClient } from "@prisma/client";

/** Records a sensitive admin action. It never throws: a logging problem must not break the action itself. */
export async function audit(prisma: PrismaClient, actorId: string | null, action: string, target?: { type: string; id: string }, meta?: Record<string, unknown>) {
  try {
    await prisma.auditLog.create({ data: { actorId, action, targetType: target?.type, targetId: target?.id, meta: meta as Prisma.InputJsonValue | undefined } });
  } catch (e) { console.error("audit log failed", e); }
}
