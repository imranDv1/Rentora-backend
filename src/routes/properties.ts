import { Hono } from "hono";
import { desc, eq } from "drizzle-orm";
import { getDatabase } from "../db";
import { property } from "../db/app-schema";
import type { AuthBindings } from "../lib/auth";
import { toProperty } from "../lib/property-payload";

type Env = { Bindings: AuthBindings };

export const propertyRoutes = new Hono<Env>();

propertyRoutes.get("/", async (c) => {
  const rows = await getDatabase(c.env)
    .select()
    .from(property)
    .orderBy(desc(property.featured), desc(property.createdAt));

  c.header("Cache-Control", "no-store");
  return c.json(rows.map(toProperty));
});

propertyRoutes.get("/:id", async (c) => {
  const id = c.req.param("id");
  const [row] = await getDatabase(c.env)
    .select()
    .from(property)
    .where(eq(property.id, id))
    .limit(1);

  if (!row) {
    return c.json({ error: "Property not found" }, 404);
  }

  c.header("Cache-Control", "no-store");
  return c.json(toProperty(row));
});
