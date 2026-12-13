import { requireUser } from "./session";

/** Real admin check: must be logged in AND have isAdmin = true on their user row. Throws a Response on failure. */
export async function requireAdmin(req: Request): Promise<{ adminId: string }> {
  const user = await requireUser(req);
  if (!user.isAdmin) throw new Response("Forbidden", { status: 403 });
  return { adminId: user.id };
}
