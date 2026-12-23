"use server";

import { auth, endsSession, getKeycloakTokens, keycloakIssuer } from "@/lib/auth";
import { env } from "@/lib/env";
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
  const reqHeaders = await headers();
  const session = await auth.api.getSession({ headers: reqHeaders });

  if (!session?.user?.id) {
    return null;
  }

  try {
    const tokenResponse = await getKeycloakTokens(reqHeaders);

    if (!tokenResponse?.accessToken) {
      await auth.api.signOut({ headers: reqHeaders });
      return null;
    }

    return {
      token: tokenResponse.accessToken,
      expiresAt: tokenResponse.accessTokenExpiresAt?.getTime() ?? null,
    };
  } catch (error) {
    if (!endsSession(error)) {
      throw error;
    }
    console.warn(
      "[getAccessToken] Token fetch failed:",
      error instanceof Error ? error.message : String(error),
    );
    await auth.api.signOut({ headers: reqHeaders });
    return null;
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

async function endSession(): Promise<FetchUserResult> {
  try {
    await auth.api.signOut({ headers: await headers() });
    return { status: "unauthenticated" };
  } catch {
    return { status: "error" };
  }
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

    return refusesAnonymousCaller(response) ? await endSession() : { status: "error" };
  } catch (error) {
    if (error instanceof GraphQLHttpError && error.status === 401) return endSession();
    return { status: "error" };
  }
}
