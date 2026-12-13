import { getSessionUser } from "@/lib/session";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const u = await getSessionUser(req);
  if (!u) return Response.json({ error: "Unauthorized" }, { status: 401 });
  return Response.json({
    id: u.id, firstName: u.firstName, lastName: u.lastName, email: u.email,
    emailVerified: u.emailVerified, kycStatus: u.kycStatus, isAdmin: u.isAdmin,
  });
}
