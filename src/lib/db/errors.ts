/**
 * Postgres error inspection that sees through Drizzle's wrapper.
 *
 * Drizzle 0.45 rethrows every driver failure as a `DrizzleQueryError` whose
 * own message is "Failed query: …" and whose `cause` is the original
 * `postgres` error carrying `code`/`constraint_name`. A check that reads
 * `error.code` on the thrown value therefore never matches, so every
 * "already exists" branch fell through to a generic 500. This walks the
 * `cause` chain to find the real driver error.
 */

type PgDriverError = { code: string; constraint_name?: string };

function findPgError(error: unknown): PgDriverError | null {
  let current: unknown = error;
  for (let depth = 0; depth < 5 && current; depth += 1) {
    if (
      typeof current === "object" &&
      "code" in current &&
      typeof (current as { code: unknown }).code === "string"
    ) {
      return current as PgDriverError;
    }
    current =
      typeof current === "object" && "cause" in current
        ? (current as { cause: unknown }).cause
        : null;
  }
  return null;
}

/** The violated constraint when `error` is a Postgres unique violation
 * (`23505`), otherwise `null`. `constraint` may be undefined if the driver
 * didn't report one. */
export function uniqueViolation(
  error: unknown,
): { constraint: string | undefined } | null {
  const pg = findPgError(error);
  return pg?.code === "23505" ? { constraint: pg.constraint_name } : null;
}

export function isUniqueViolation(error: unknown): boolean {
  return uniqueViolation(error) !== null;
}
