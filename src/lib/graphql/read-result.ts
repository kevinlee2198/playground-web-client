export type NotCompleted =
  | { kind: "signedOut"; session: string | null }
  | { kind: "someoneElse" }
  | { kind: "unavailable" }
  | { kind: "failed"; reference: string | null };
