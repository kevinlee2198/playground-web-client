"use server";

import { auth, keycloakIssuer } from "@/lib/auth";
import { env } from "@/lib/env";
import { authQuery } from "@/lib/graphql-request";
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
    const tokens = await auth.api.getAccessToken({
      headers: reqHeaders,
      body: { providerId: "keycloak" },
    });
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
    const tokenResponse = await auth.api.getAccessToken({
      headers: reqHeaders,
      body: { providerId: "keycloak" },
    });

    if (!tokenResponse?.accessToken) {
      await auth.api.signOut({ headers: reqHeaders });
      return null;
    }

    return {
      token: tokenResponse.accessToken,
      expiresAt: tokenResponse.accessTokenExpiresAt?.getTime() ?? null,
    };
  } catch (error) {
    console.warn(
      "[getAccessToken] Token fetch failed:",
      error instanceof Error ? error.message : String(error),
    );
    return null;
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

    const reqHeaders = await headers();
    await auth.api.signOut({ headers: reqHeaders });
    return { status: "unauthenticated" };
  } catch {
    return { status: "error" };
  }
}
