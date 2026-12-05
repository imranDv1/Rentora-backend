import { Hono } from "hono";
import { and, desc, eq } from "drizzle-orm";
import { getDatabase } from "../db";
import { favorite, property } from "../db/app-schema";
import type { AuthBindings } from "../lib/auth";
import { toProperty } from "../lib/property-payload";
import { getRequestSession } from "../lib/session";

type Env = { Bindings: AuthBindings };

export const favoriteRoutes = new Hono<Env>();

favoriteRoutes.get("/", async (c) => {
  const session = await getRequestSession(c.env, c.req.raw.headers);

  if (!session?.user) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  const rows = await getDatabase(c.env)
    .select({ property })
    .from(favorite)
    .innerJoin(property, eq(favorite.propertyId, property.id))
    .where(eq(favorite.userId, session.user.id))
    .orderBy(desc(favorite.createdAt));

  c.header("Cache-Control", "no-store");

  return c.json({
    ids: rows.map((row) => row.property.id),
    properties: rows.map((row) => toProperty(row.property)),
  });
});

favoriteRoutes.post("/", async (c) => {
  const session = await getRequestSession(c.env, c.req.raw.headers);

  if (!session?.user) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  const body = await c.req.json().catch(() => null);
  const propertyId =
    body && typeof body === "object" && typeof body.propertyId === "string"
      ? body.propertyId
      : "";

  if (!propertyId) {
    return c.json({ error: "propertyId is required" }, 400);
  }

  const database = getDatabase(c.env);
  const [existingProperty] = await database
    .select({ id: property.id })
    .from(property)
    .where(eq(property.id, propertyId))
    .limit(1);

  if (!existingProperty) {
    return c.json({ error: "Property not found" }, 404);
  }

  await database
    .insert(favorite)
    .values({
      id: crypto.randomUUID(),
      userId: session.user.id,
      propertyId,
    })
    .onConflictDoNothing();

  return c.json({ saved: true });
});

favoriteRoutes.delete("/:propertyId", async (c) => {
  const session = await getRequestSession(c.env, c.req.raw.headers);

  if (!session?.user) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  await getDatabase(c.env)
    .delete(favorite)
    .where(
      and(
        eq(favorite.userId, session.user.id),
        eq(favorite.propertyId, c.req.param("propertyId")),
      ),
    );

  return c.json({ saved: false });
});
