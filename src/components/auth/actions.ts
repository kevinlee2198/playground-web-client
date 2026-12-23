"use server";

import { auth, getKeycloakTokens, keycloakIssuer } from "@/lib/auth";
import { env } from "@/lib/env";
import { readToken, SignedOutError } from "@/lib/graphql/access-token";
import {
  authQuery,
  ErrorClassification,
  GraphQLHttpError,
  type GraphQLResponse,
} from "@/lib/graphql-request";
import { headers } from "next/headers";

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

export async function getKeycloakLogoutUrl(): Promise<string> {
  const clientId = env.KEYCLOAK_CLIENT_ID;
  const redirectUri = env.BETTER_AUTH_URL;
  const reqHeaders = await headers();

  // Retrieve the id_token before signing out so Keycloak can skip the
  // "Do you want to log out?" confirmation screen.
  let idToken: string | undefined;
  try {
    const tokens = await getKeycloakTokens(reqHeaders);
    idToken = tokens?.idToken;
  } catch {
  }

  await auth.api.signOut({ headers: reqHeaders });

  const logoutUrl = new URL(`${keycloakIssuer}/protocol/openid-connect/logout`);
  logoutUrl.searchParams.set("client_id", clientId);
  logoutUrl.searchParams.set("post_logout_redirect_uri", redirectUri);
  if (idToken) {
    logoutUrl.searchParams.set("id_token_hint", idToken);
  }

  return logoutUrl.toString();
}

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

function refusesAnonymousCaller({ errors }: GraphQLResponse): boolean {
  return (
    errors?.some(
      ({ path, extensions }) =>
        path?.length === 1 &&
        path[0] === "me" &&
        (extensions?.classification === ErrorClassification.UNAUTHORIZED ||
          extensions?.classification === ErrorClassification.FORBIDDEN),
    ) ?? false
  );
}

export async function fetchCurrentUser(): Promise<FetchUserResult> {
  try {
    const response = await authQuery({
      me: {
        id: true,
        username: true,
        firstName: true,
        lastName: true,
        displayName: true,
        email: true,
      },
    });

    if (response.data?.me) {
      return { status: "authenticated", user: response.data.me };
    }

    return { status: refusesAnonymousCaller(response) ? "unauthenticated" : "error" };
  } catch (error) {
    const isSignedOut =
      error instanceof SignedOutError ||
      (error instanceof GraphQLHttpError && error.status === 401);
    return { status: isSignedOut ? "unauthenticated" : "error" };
  }
}
