const UNIQUE_VIOLATION = "23505";

/** Drizzle wraps driver errors, so walk the cause chain. */
export function isUniqueViolation(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  if ("code" in error && error.code === UNIQUE_VIOLATION) return true;
  return isUniqueViolation(error.cause);
}
