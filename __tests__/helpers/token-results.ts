import type { TokenResult, Viewer } from "@/lib/graphql/access-token";

export const VIEWER: Viewer = { subject: "subject", session: "session", name: "Test User" };

export const SIGNED_IN: TokenResult = {
  kind: "token",
  token: "token",
  expiresAt: null,
  ...VIEWER,
  keep: async () => {},
};
export const WITHOUT_TOKEN: TokenResult = { kind: "unavailable", viewer: VIEWER };
export const UNREADABLE: TokenResult = { kind: "unavailable", viewer: null };
export const NOBODY: TokenResult = { kind: "noSession" };
export const ENDED: TokenResult = { kind: "refused", session: "session" };
