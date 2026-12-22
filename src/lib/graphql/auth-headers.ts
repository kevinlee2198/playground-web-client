import { isAPIError } from "better-auth/api";
import { headers } from "next/headers";
import { auth, getKeycloakTokens, KEYCLOAK_UNAVAILABLE } from "@/lib/auth";

export async function getAuthHeaders() {
  const reqHeaders = await headers();
  const session = await auth.api.getSession({ headers: reqHeaders });

  if (!session?.user?.id) {
    return {};
  }

  try {
    const tokenResponse = await getKeycloakTokens(reqHeaders);

    if (!tokenResponse?.accessToken) {
      console.warn(
        "[getAuthHeaders] Token empty despite valid session — stale session",
      );
      return {};
    }

    return { Authorization: `Bearer ${tokenResponse.accessToken}` };
  } catch (error) {
    if (isAPIError(error) && KEYCLOAK_UNAVAILABLE.has(error.body?.code ?? "")) {
      throw error;
    }
    console.warn(
      "[getAuthHeaders] Token fetch failed:",
      error instanceof Error ? error.message : String(error),
    );
    return {};
  }
}
