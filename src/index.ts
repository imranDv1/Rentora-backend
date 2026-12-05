import { Hono } from "hono";
import { cors } from "hono/cors";
import type { AuthBindings } from "./lib/auth";
import { getAuth } from "./lib/auth-instance";
import { parseOrigins } from "./lib/origins";
import { adminRoutes } from "./routes/admin";
import { favoriteRoutes } from "./routes/favorites";
import { propertyRoutes } from "./routes/properties";
import { requestRoutes } from "./routes/requests";

type Env = {
  Bindings: AuthBindings;
};

const app = new Hono<Env>();

function allowedOrigins(env: AuthBindings) {
  return parseOrigins([
    env.FRONTEND_URL ?? "http://localhost:3000",
    env.TRUSTED_ORIGINS,
  ]);
}

app.use(
  "/api/*",
  cors({
    origin: (origin, c) => {
      const origins = allowedOrigins(c.env);
      return origins.includes(origin) ? origin : origins[0];
    },
    credentials: true,
    allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowHeaders: ["Content-Type", "Authorization"],
    exposeHeaders: ["set-auth-token"],
    maxAge: 86400,
  }),
);

// Every Better Auth endpoint (OTP, sign-in, OAuth callbacks, session, ...)
// is served from here.
app.all("/api/auth/*", (c) => getAuth(c.env).handler(c.req.raw));

app.route("/api/properties", propertyRoutes);
app.route("/api/favorites", favoriteRoutes);
app.route("/api/requests", requestRoutes);
app.route("/api/admin", adminRoutes);

app.get("/", (c) =>
  c.json({
    name: "rentora-api",
    status: "ok",
    auth: "/api/auth",
    properties: "/api/properties",
  }),
);

app.get("/health", (c) =>
  c.json({
    status: "ok",
    configured: {
      auth: Boolean(c.env.BETTER_AUTH_SECRET),
      database: Boolean(c.env.DATABASE_URL),
      resend: Boolean(c.env.RESEND_API_KEY),
      google: Boolean(c.env.GOOGLE_CLIENT_ID && c.env.GOOGLE_CLIENT_SECRET),
      uploadthing: Boolean(c.env.UPLOADTHING_TOKEN),
    },
  }),
);

app.get("/api/session", async (c) => {
  const session = await getAuth(c.env).api.getSession({
    headers: c.req.raw.headers,
  });

  c.header("Cache-Control", "no-store");
  return c.json(session);
});

app.notFound((c) => c.json({ error: "Not found" }, 404));

app.onError((error, c) => {
  console.error(error);
  return c.json(
    {
      error: "Internal server error",
      message: error instanceof Error ? error.message : "Unknown error",
    },
    500,
  );
});

export default app;
