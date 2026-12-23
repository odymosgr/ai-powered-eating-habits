// A write the database refused by one of its own checks, so the same write can
// never work: a check constraint, or a raised check_violation.
export function isRefused(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "23514"
  );
}
