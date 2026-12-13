import { Prisma, PrismaClient, RuleStatus } from "@prisma/client";
import { ApiError } from "./api";
import { formatBps, money } from "./money";

type RuleRow = Prisma.SplitRuleGetPayload<{ include: { wallet: true; beneficiary: true } }>;

function view(r: RuleRow) {
  const isWallet = r.walletId !== null;
  return {
    id: r.id, name: r.name, status: r.status, priority: r.priority,
    destinationType: isWallet ? "WALLET" : "BENEFICIARY",
    destinationId: (isWallet ? r.walletId : r.beneficiaryId)!,
    destinationName: isWallet ? r.wallet?.name : r.beneficiary?.name,
    method: r.method,
    value: r.method === "FIXED" ? money(r.value) : { basisPoints: r.value.toString(), percent: formatBps(r.value) },
    createdAt: r.createdAt,
  };
}
const include = { wallet: true, beneficiary: true } as const;

async function ownedRule(prisma: PrismaClient, userId: string, id: string) {
  const r = await prisma.splitRule.findFirst({ where: { id, userId }, include });
  if (!r) throw new ApiError("Rule not found.", 404);
  return r;
}

export async function listRules(prisma: PrismaClient, userId: string, status?: RuleStatus) {
  const rules = await prisma.splitRule.findMany({
    where: { userId, ...(status && { status }) },
    include,
    orderBy: [{ priority: "asc" }, { createdAt: "asc" }], // same order the engine runs them (FR-15)
  });
  return rules.map(view);
}

export async function getRule(prisma: PrismaClient, userId: string, id: string) {
  const r = await ownedRule(prisma, userId, id);
  const history = await prisma.executionItem.findMany({
    where: { ruleId: r.id }, orderBy: { id: "desc" }, take: 20,
    include: { execution: { select: { id: true, createdAt: true, trigger: true } } },
  });
  return {
    ...view(r),
    executionHistory: history.map((i) => ({
      executionId: i.execution.id, date: i.execution.createdAt, trigger: i.execution.trigger,
      requested: money(i.requested), allocated: money(i.allocated), status: i.status,
    })),
  };
}

export async function createRule(
  prisma: PrismaClient,
  userId: string,
  input: { name: string; destinationType: "WALLET" | "BENEFICIARY"; destinationId: string; method: "FIXED" | "PERCENTAGE"; value: bigint; priority: number }
) {
  // The destination must belong to this user (and a wallet must not be archived).
  const destination =
    input.destinationType === "WALLET"
      ? await prisma.wallet.findFirst({ where: { id: input.destinationId, userId, archivedAt: null }, include: { rule: true } })
      : await prisma.beneficiary.findFirst({ where: { id: input.destinationId, userId, archivedAt: null }, include: { rule: true } });
  if (!destination) throw new ApiError("Destination not found.", 404);
  if (destination.rule) {
    // One rule per destination: send the user to reconfigure the existing one (FR-14).
    throw new ApiError("This destination already has a split rule. Edit that rule instead.", 409, { existingRuleId: destination.rule.id });
  }

  try {
    const rule = await prisma.splitRule.create({
      data: {
        userId, name: input.name, method: input.method, value: input.value, priority: input.priority,
        status: "DRAFT", // saving a draft never moves money (FR-16)
        ...(input.destinationType === "WALLET" ? { walletId: input.destinationId } : { beneficiaryId: input.destinationId }),
      },
      include,
    });
    return view(rule);
  } catch (e) {
    // The database's unique constraint is the final guard if two requests raced.
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      throw new ApiError("This destination already has a split rule.", 409);
    }
    throw e;
  }
}

export async function updateRule(
  prisma: PrismaClient,
  userId: string,
  id: string,
  patch: { name?: string; method?: "FIXED" | "PERCENTAGE"; value?: bigint; priority?: number }
) {
  const r = await ownedRule(prisma, userId, id);
  // Method and value must stay consistent: a percentage can't exceed 100%.
  const method = patch.method ?? r.method;
  const value = patch.value ?? r.value;
  if (method === "PERCENTAGE" && value > 10_000n) throw new ApiError("A percentage rule can't be more than 100%.", 400);
  if (patch.method && patch.method !== r.method && patch.value === undefined) {
    throw new ApiError("Provide a new value when changing the allocation method.", 400);
  }
  const updated = await prisma.splitRule.update({
    where: { id: r.id },
    data: { ...(patch.name && { name: patch.name }), method, value, ...(patch.priority && { priority: patch.priority }) },
    include,
  });
  return view(updated); // applies from the next split; past executions keep their snapshots
}

/** Activation is a restricted financial action: checked on the backend (FR-06, FR-16). */
export async function activateRule(prisma: PrismaClient, userId: string, id: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  if (user.kycStatus !== "APPROVED") {
    throw new ApiError("Complete identity verification before activating rules.", 403, { code: "KYC_REQUIRED", kycStatus: user.kycStatus });
  }
  const r = await ownedRule(prisma, userId, id);
  if (r.beneficiary && !r.beneficiary.accountName) throw new ApiError("This beneficiary's account hasn't been verified.", 422);
  return view(await prisma.splitRule.update({ where: { id: r.id }, data: { status: "ACTIVE" }, include }));
}

export async function pauseRule(prisma: PrismaClient, userId: string, id: string) {
  const r = await ownedRule(prisma, userId, id);
  if (r.status !== "ACTIVE") throw new ApiError("Only active rules can be paused.", 409);
  return view(await prisma.splitRule.update({ where: { id: r.id }, data: { status: "PAUSED" }, include }));
}

export async function deleteRule(prisma: PrismaClient, userId: string, id: string) {
  const r = await ownedRule(prisma, userId, id);
  await prisma.splitRule.delete({ where: { id: r.id } }); // execution items keep their snapshots (ruleId is set to null)
  return { ok: true };
}
