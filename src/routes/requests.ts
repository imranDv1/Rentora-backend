import { Hono } from "hono";
import { eq } from "drizzle-orm";
import { getDatabase } from "../db";
import { property, rentalRequest } from "../db/app-schema";
import type { AuthBindings } from "../lib/auth";
import { getRequestSession } from "../lib/session";

type Env = { Bindings: AuthBindings };

export const requestRoutes = new Hono<Env>();

function asString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

requestRoutes.post("/", async (c) => {
  const body = await c.req.json().catch(() => null);
  const record = body && typeof body === "object" ? (body as Record<string, unknown>) : null;

  const propertyId = asString(record?.propertyId);
  const moveInDate = asString(record?.moveInDate);
  const leaseLength = asString(record?.leaseLength);
  const name = asString(record?.name);
  const email = asString(record?.email).toLowerCase();
  const phone = asString(record?.phone);
  const note = asString(record?.note);

  if (!propertyId || !moveInDate || !leaseLength || !name || !email) {
    return c.json(
      { error: "Property, name, email, move-in date, and lease length are required." },
      400,
    );
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return c.json({ error: "A valid email address is required." }, 400);
  }

  const database = getDatabase(c.env);
  const [listing] = await database
    .select({
      id: property.id,
      title: property.title,
      price: property.price,
    })
    .from(property)
    .where(eq(property.id, propertyId))
    .limit(1);

  if (!listing) {
    return c.json({ error: "Property not found." }, 404);
  }

  const session = await getRequestSession(c.env, c.req.raw.headers);

  const [created] = await database
    .insert(rentalRequest)
    .values({
      id: crypto.randomUUID(),
      propertyId: listing.id,
      propertyTitle: listing.title,
      userId: session?.user?.id ?? null,
      name,
      email,
      phone: phone || null,
      moveInDate,
      leaseLength,
      monthlyRent: listing.price,
      status: "pending",
      note: note || null,
    })
    .returning();

  return c.json(
    {
      id: created.id,
      status: created.status,
      propertyId: created.propertyId,
      propertyTitle: created.propertyTitle,
      moveInDate: created.moveInDate,
      leaseLength: created.leaseLength,
      monthlyRent: created.monthlyRent,
      createdAt: created.createdAt,
    },
    201,
  );
});
