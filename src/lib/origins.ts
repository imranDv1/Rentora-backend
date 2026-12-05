/**
 * Normalise an origin/env value.
 *
 * Handles the common copy-paste mistakes in `.env` files: trailing slashes,
 * surrounding whitespace, and inline comments such as
 * `BETTER_AUTH_URL=http://localhost:3000 # base url`.
 */
export function normalizeOrigin(value?: string | null): string | undefined {
  const cleaned = value?.split("#")[0]?.trim().replace(/\/+$/, "");
  return cleaned ? cleaned : undefined;
}

export function parseOrigins(values: Array<string | undefined>): string[] {
  return Array.from(
    new Set(
      values
        .flatMap((value) => value?.split(",") ?? [])
        .map((value) => normalizeOrigin(value))
        .filter((value): value is string => Boolean(value)),
    ),
  );
}
