import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema";

export function createDatabase(databaseUrl: string) {
  if (!databaseUrl) {
    throw new Error(
      "DATABASE_URL is missing. Add your Neon connection string to .env / .dev.vars.",
    );
  }

  // Neon's HTTP driver is stateless, which is required on Cloudflare Workers
  // (Workers cannot keep connection-pooled clients alive across requests).
  return drizzle(neon(databaseUrl), { schema });
}

export type Database = ReturnType<typeof createDatabase>;

/**
 * Reuse one Drizzle client per Worker isolate. The Neon HTTP client is
 * stateless, so this is just avoiding repeated construction per request.
 */
const databaseCache = new WeakMap<object, Database>();

export function getDatabase(bindings: { DATABASE_URL: string }): Database {
  const cached = databaseCache.get(bindings);

  if (cached) return cached;

  const database = createDatabase(bindings.DATABASE_URL);
  databaseCache.set(bindings, database);
  return database;
}
