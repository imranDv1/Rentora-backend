import { eq } from "drizzle-orm";
import { getDatabase } from "../db";
import * as schema from "../db/schema";
import { parseAdminEmails, type AuthBindings } from "./auth";
import { getAuth } from "./auth-instance";

export async function getRequestSession(
  env: AuthBindings,
  headers: Headers,
) {
  return getAuth(env).api.getSession({ headers });
}

type AdminResult =
  | { ok: true; session: NonNullable<Awaited<ReturnType<typeof getRequestSession>>> }
  | { ok: false; status: 401 | 403; error: string };

/**
 * Authorise an admin request using the Better Auth session.
 *
 * Besides the seeded `role` on the user, this also promotes a signed-in user
 * when their email is listed in `ADMIN_EMAILS`, or when the database has no
 * administrator yet (first-admin bootstrap). That keeps existing accounts
 * working after the admin plugin is introduced.
 */
export async function requireAdmin(
  env: AuthBindings,
  headers: Headers,
): Promise<AdminResult> {
  const session = await getRequestSession(env, headers);

  if (!session?.user) {
    return { ok: false, status: 401, error: "Unauthorized" };
  }

  const role = (session.user as { role?: string | null }).role;

  if (role === "admin") {
    return { ok: true, session };
  }

  const email = session.user.email.toLowerCase();
  const adminEmails = parseAdminEmails(env.ADMIN_EMAILS);
  let promote = adminEmails.includes(email);

  if (!promote) {
    const database = getDatabase(env);

    try {
      const existingAdmin = await database
        .select({ id: schema.user.id })
        .from(schema.user)
        .where(eq(schema.user.role, "admin"))
        .limit(1);

      promote = existingAdmin.length === 0;
    } catch (error) {
      console.error("Could not check for an existing admin", error);
    }

    if (!promote) {
      return { ok: false, status: 403, error: "Forbidden" };
    }

    await database
      .update(schema.user)
      .set({ role: "admin" })
      .where(eq(schema.user.id, session.user.id));
  } else {
    await getDatabase(env)
      .update(schema.user)
      .set({ role: "admin" })
      .where(eq(schema.user.id, session.user.id));
  }

  return { ok: true, session };
}
