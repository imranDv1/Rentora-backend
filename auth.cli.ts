/**
 * Config used only by the Better Auth CLI (`bun run auth:generate`).
 * It never runs inside the Worker, so plain literal placeholders are fine.
 */
import { createAuth } from "./src/lib/auth";

export const auth = createAuth({
  BETTER_AUTH_SECRET: "cli-only-placeholder-secret-000000000000",
  BETTER_AUTH_URL: "http://localhost:3000",
  DATABASE_URL: "postgresql://user:password@localhost:5432/database",
  RESEND_API_KEY: "re_cli_only_placeholder",
  EMAIL_FROM: "Rentora <onboarding@resend.dev>",
  FRONTEND_URL: "http://localhost:3000",
});
