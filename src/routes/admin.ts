import { Hono } from "hono";
import { desc, eq } from "drizzle-orm";
import { UTApi } from "uploadthing/server";
import { getDatabase } from "../db";
import { property, rentalRequest } from "../db/app-schema";
import type { AuthBindings } from "../lib/auth";
import {
  buildPropertyRecord,
  PropertyInputError,
  toProperty,
} from "../lib/property-payload";
import { requireAdmin } from "../lib/session";

type Env = { Bindings: AuthBindings };

export const adminRoutes = new Hono<Env>();

adminRoutes.get("/status", async (c) => {
  const result = await requireAdmin(c.env, c.req.raw.headers);

  if (!result.ok) {
    return c.json({
      authenticated: result.status === 403,
      isAdmin: false,
    });
  }

  return c.json({ authenticated: true, isAdmin: true });
});

adminRoutes.get("/properties", async (c) => {
  const result = await requireAdmin(c.env, c.req.raw.headers);

  if (!result.ok) {
    return c.json({ error: result.error }, result.status);
  }

  const rows = await getDatabase(c.env)
    .select()
    .from(property)
    .orderBy(desc(property.createdAt));

  c.header("Cache-Control", "no-store");
  return c.json(rows.map(toProperty));
});

adminRoutes.post("/properties", async (c) => {
  const result = await requireAdmin(c.env, c.req.raw.headers);

  if (!result.ok) {
    return c.json({ error: result.error }, result.status);
  }

  const body = await c.req.json().catch(() => null);

  try {
    const record = buildPropertyRecord(body);
    const [row] = await getDatabase(c.env)
      .insert(property)
      .values(record)
      .returning();

    return c.json(toProperty(row), 201);
  } catch (error) {
    if (error instanceof PropertyInputError) {
      return c.json({ error: error.message }, 400);
    }

    throw error;
  }
});

adminRoutes.patch("/properties/:id", async (c) => {
  const result = await requireAdmin(c.env, c.req.raw.headers);

  if (!result.ok) {
    return c.json({ error: result.error }, result.status);
  }

  const database = getDatabase(c.env);
  const id = c.req.param("id");
  const [existing] = await database
    .select()
    .from(property)
    .where(eq(property.id, id))
    .limit(1);

  if (!existing) {
    return c.json({ error: "Property not found" }, 404);
  }

  const body = await c.req.json().catch(() => null);

  try {
    const record = buildPropertyRecord(body, existing);
    const [row] = await database
      .update(property)
      .set(record)
      .where(eq(property.id, id))
      .returning();

    return c.json(toProperty(row));
  } catch (error) {
    if (error instanceof PropertyInputError) {
      return c.json({ error: error.message }, 400);
    }

    throw error;
  }
});

adminRoutes.delete("/properties/:id", async (c) => {
  const result = await requireAdmin(c.env, c.req.raw.headers);

  if (!result.ok) {
    return c.json({ error: result.error }, result.status);
  }

  const [deleted] = await getDatabase(c.env)
    .delete(property)
    .where(eq(property.id, c.req.param("id")))
    .returning({ id: property.id });

  if (!deleted) {
    return c.json({ error: "Property not found" }, 404);
  }

  return c.json({ deleted: true, id: deleted.id });
});

adminRoutes.post("/upload", async (c) => {
  const result = await requireAdmin(c.env, c.req.raw.headers);

  if (!result.ok) {
    return c.json({ error: result.error }, result.status);
  }

  if (!c.env.UPLOADTHING_TOKEN) {
    return c.json(
      { error: "UPLOADTHING_TOKEN is not configured on the server." },
      500,
    );
  }

  let file: File;

  try {
    const form = await c.req.formData();
    const upload = form.get("file");

    if (!(upload instanceof File)) {
      return c.json({ error: "Attach an image under the 'file' field." }, 400);
    }

    file = upload;
  } catch {
    return c.json({ error: "Could not read the uploaded file." }, 400);
  }

  if (!file.type.startsWith("image/")) {
    return c.json({ error: "Only image uploads are supported." }, 400);
  }

  const utapi = new UTApi({ token: c.env.UPLOADTHING_TOKEN });
  const uploaded = await utapi.uploadFiles(file, { acl: "public-read" });

  if (uploaded.error) {
    return c.json({ error: uploaded.error.message }, 400);
  }

  return c.json({
    url: uploaded.data.ufsUrl || uploaded.data.url,
    key: uploaded.data.key,
  });
});

adminRoutes.get("/requests", async (c) => {
  const result = await requireAdmin(c.env, c.req.raw.headers);

  if (!result.ok) {
    return c.json({ error: result.error }, result.status);
  }

  const rows = await getDatabase(c.env)
    .select()
    .from(rentalRequest)
    .orderBy(desc(rentalRequest.createdAt));

  c.header("Cache-Control", "no-store");
  return c.json(rows);
});

adminRoutes.patch("/requests/:id", async (c) => {
  const result = await requireAdmin(c.env, c.req.raw.headers);

  if (!result.ok) {
    return c.json({ error: result.error }, result.status);
  }

  const body = await c.req.json().catch(() => null);
  const status =
    body && typeof body === "object" && typeof (body as { status?: unknown }).status === "string"
      ? (body as { status: string }).status
      : "";

  const allowed = ["pending", "contacted", "approved", "closed"] as const;
  if (!allowed.includes(status as (typeof allowed)[number])) {
    return c.json({ error: "Invalid status." }, 400);
  }

  const [updated] = await getDatabase(c.env)
    .update(rentalRequest)
    .set({ status: status as (typeof allowed)[number] })
    .where(eq(rentalRequest.id, c.req.param("id")))
    .returning();

  if (!updated) {
    return c.json({ error: "Request not found." }, 404);
  }

  return c.json(updated);
});
