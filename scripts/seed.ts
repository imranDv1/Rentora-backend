/**
 * Seed the six starter listings into Postgres.
 *
 * Existing rows are left untouched (`onConflictDoNothing`), so running this
 * after the admin has edited or created homes is safe.
 *
 * Usage: bun run db:seed
 */
import "dotenv/config";
import { properties } from "../../frontend/lib/properties";
import { createDatabase } from "../src/db";
import { property } from "../src/db/app-schema";

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error("DATABASE_URL is missing. Add it to backend/.env first.");
}

const database = createDatabase(databaseUrl);

const rows = properties.map((item) => ({
  id: item.id,
  title: item.title,
  type: item.type,
  tagline: item.tagline,
  tag: item.tag ?? null,
  featured: item.featured ?? false,
  location: item.location,
  price: item.price,
  beds: item.beds,
  baths: item.baths,
  area: item.area,
  rating: item.rating,
  reviews: item.reviews,
  yearBuilt: item.yearBuilt,
  images: item.images,
  description: item.description,
  amenities: item.amenities,
  landlord: item.landlord,
  availability: item.availability,
}));

await database.insert(property).values(rows).onConflictDoNothing();

console.log(`Seeded ${rows.length} starter listings (existing rows kept).`);
