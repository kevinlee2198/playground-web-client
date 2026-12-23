import { vi } from "vitest";
import type { TokenResult } from "@/lib/graphql/access-token";

export const readToken = vi.fn(
  async (): Promise<TokenResult> => ({
    kind: "token",
    token: "token",
    expiresAt: null,
    subject: "subject",
    session: "session",
    name: "Test User",
    keep: async () => {},
  }),
);
