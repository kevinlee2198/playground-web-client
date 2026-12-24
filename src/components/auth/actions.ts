"use server";

import { readToken } from "@/lib/graphql/access-token";
import { exchange } from "@/lib/graphql/exchange";
import { jsonToGraphQLQuery } from "json-to-graphql-query";

interface CurrentUserInfo {
  id: string;
  username: string;
  firstName: string;
  lastName: string;
  displayName: string;
  email: string;
}

export type FetchUserResult =
  | { status: "authenticated"; user: CurrentUserInfo }
  | { status: "unauthenticated" }
  | { status: "error" };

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

const CURRENT_USER = jsonToGraphQLQuery({
  query: {
    me: {
      id: true,
      username: true,
      firstName: true,
      lastName: true,
      displayName: true,
      email: true,
    },
  },
});

export async function fetchCurrentUser(): Promise<FetchUserResult> {
  const answer = await exchange<{ me: CurrentUserInfo | null }>(
    { query: CURRENT_USER },
    { auth: "required" },
  );
  if (answer.kind === "signedOut") return { status: "unauthenticated" };
  const user = answer.kind === "answer" ? answer.data?.me : null;
  return user ? { status: "authenticated", user } : { status: "error" };
}
