import { createAuth, type Auth, type AuthBindings } from "./auth";

/**
 * Cache one auth instance per Worker isolate. `env` is stable for the life of
 * an isolate, and the cache means we don't rebuild the adapter on each request.
 */
const authCache = new WeakMap<object, Auth>();

export function getAuth(env: AuthBindings): Auth {
  const cached = authCache.get(env);

  if (cached) return cached;

  const auth = createAuth(env);
  authCache.set(env, auth);
  return auth;
}
