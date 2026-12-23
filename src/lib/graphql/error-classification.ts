const CLASSIFICATIONS = [
  "BAD_REQUEST",
  "FORBIDDEN",
  "INTERNAL_ERROR",
  "NOT_FOUND",
  "UNAUTHORIZED",
  "UNAVAILABLE",
] as const;

export type ErrorClassification = (typeof CLASSIFICATIONS)[number];

export function parseClassification(value: unknown): ErrorClassification {
  return CLASSIFICATIONS.find((classification) => classification === value) ?? "INTERNAL_ERROR";
}
