"use server";

import { readToken } from "@/lib/graphql/access-token";

export interface TokenInfo {
  token: string;
  expiresAt: number | null;
}

export async function getAccessToken(): Promise<TokenInfo | null> {
  const result = await readToken();
  switch (result.kind) {
    case "token":
      await result.keep();
      return { token: result.token, expiresAt: result.expiresAt };
    case "noSession":
    case "refused":
      return null;
    case "unavailable":
      throw new Error("The access token could not be fetched");
  }
}
