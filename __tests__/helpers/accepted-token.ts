import type { TokenResult } from "@/lib/graphql/access-token";

export async function readToken(): Promise<TokenResult> {
  return {
    kind: "token",
    token: "token",
    expiresAt: null,
    subject: "subject",
    session: "session",
    name: "Test User",
    keep: async () => {},
  };
}
