import { BASE_ERROR_CODES, betterAuth, type BetterAuthPlugin } from "better-auth";
import { APIError, createAuthMiddleware, isAPIError } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { genericOAuth, keycloak } from "better-auth/plugins/generic-oauth";
import { env } from "./env";

export const keycloakIssuer = `${env.KEYCLOAK_URL}/realms/${env.KEYCLOAK_REALM}`;

const KEYCLOAK_TIMEOUT_MS = 5000;

function refusesRefreshToken(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "status" in error &&
    error.status === 400 &&
    "error" in error &&
    error.error === "invalid_grant"
  );
}

function reportRefreshRefusals(): BetterAuthPlugin {
  const refusals = new WeakSet<object>();
  const matcher = ({ path }: { path?: string }) => path === "/get-access-token";
  return {
    id: "report-refresh-refusals",
    hooks: {
      before: [
        {
          matcher,
          handler: createAuthMiddleware(async ({ context }) => {
            context.socialProviders = context.socialProviders.map((provider) => ({
              ...provider,
              refreshAccessToken: async (...args) => {
                try {
                  return await provider.refreshAccessToken!(...args);
                } catch (error) {
                  if (refusesRefreshToken(error)) refusals.add(context);
                  throw error;
                }
              },
            }));
          }),
        },
      ],
      after: [
        {
          matcher,
          handler: createAuthMiddleware(async ({ context }) => {
            if (refusals.has(context)) {
              throw APIError.from("UNAUTHORIZED", {
                code: "KEYCLOAK_REFRESH_REFUSED",
                message: "Keycloak refused the refresh token",
              });
            }
          }),
        },
      ],
    },
  };
}

export const auth = betterAuth({
  session: {
    cookieCache: {
      maxAge: 60 * 60,
      refreshCache: { updateAge: 55 * 60 },
    },
  },
  account: { accountLinking: { disableImplicitLinking: true } },
  disabledPaths: [
    "/refresh-token",
    "/account-info",
    "/list-accounts",
    "/list-sessions",
    "/update-user",
    "/update-session",
    "/link-social",
    "/unlink-account",
  ],
  hooks: {
    // genericOAuth gives Keycloak an id_token sign-in that skips PKCE, state and nonce,
    // and has no option to turn it off.
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path === "/sign-in/social" && ctx.body?.idToken) {
        throw APIError.from("NOT_FOUND", BASE_ERROR_CODES.ID_TOKEN_NOT_SUPPORTED);
      }
    }),
  },
  rateLimit: {
    // Better Auth limits per client address: 3 sign-ins per 10 s, which locks out shared networks,
    // and one bucket for all of the proxy's calls, which carry no address.
    customRules: {
      "/sign-in/social": false,
      "/get-session": false,
      "/get-access-token": false,
    },
  },
  // Without a database Better Auth still keeps each user, account and session in process memory
  // and reuses them on the next sign-in; drop them at once so the cookies are the only state.
  databaseHooks: {
    user: {
      create: {
        after: async (user, context) => {
          await context?.context.internalAdapter.deleteUser(user.id);
        },
      },
    },
    session: {
      create: {
        after: async (session, context) => {
          await context?.context.internalAdapter.deleteSession(session.token);
        },
      },
    },
  },
  plugins: [
    genericOAuth({
      config: [
        keycloak({
          clientId: env.KEYCLOAK_CLIENT_ID,
          issuer: keycloakIssuer,
          disableProviderLogout: true,
        }),
      ],
    }),
    reportRefreshRefusals(),
    nextCookies(), // make sure this is the last plugin in the array
  ],
});

// Better Auth sets no timeout on its calls to Keycloak.
export async function withinKeycloakTimeout<T>(work: Promise<T>) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () =>
        reject(
          APIError.from("GATEWAY_TIMEOUT", {
            code: "KEYCLOAK_TIMEOUT",
            message: "Keycloak did not answer in time",
          }),
        ),
      KEYCLOAK_TIMEOUT_MS,
    );
  });
  try {
    return await Promise.race([work, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

export function getKeycloakTokens(headers: Headers) {
  return withinKeycloakTimeout(
    auth.api.getAccessToken({
      headers,
      body: { useAccountCookie: true },
      // genericOAuth retries a discovery that failed at start-up only for requests that name the provider.
      query: { provider: "keycloak" },
    }),
  );
}

export function endsSession(error: unknown) {
  return (
    isAPIError(error) &&
    (error.statusCode === 401 || error.body?.code === BASE_ERROR_CODES.ACCOUNT_NOT_FOUND.code)
  );
}
