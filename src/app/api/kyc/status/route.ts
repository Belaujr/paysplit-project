import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/session";
import { provisionSalaryAccount } from "@/lib/virtual-account";

export const runtime = "nodejs";

export async function GET(req: Request) {
  let userId: string;
  try { userId = await requireUserId(req); } catch (r) { return r as Response; }

  const user = await prisma.user.findUnique({ where: { id: userId }, include: { accounts: { where: { type: "SALARY" } } } });
  if (!user) return Response.json({ error: "User not found" }, { status: 404 });

  let salary = user.accounts[0];
  // Approved but no account yet (e.g. Paystack was down at approval time): try again now.
  if (user.kycStatus === "APPROVED" && !salary?.accountNumber) {
    try { salary = await provisionSalaryAccount(prisma, userId); } catch { /* shown as pending below */ }
  }

  return Response.json({
    kycStatus: user.kycStatus,
    salaryAccount: salary?.accountNumber
      ? { accountNumber: salary.accountNumber, bankName: salary.bankName, accountName: salary.accountName }
      : null,
  });
}
