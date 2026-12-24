import {
  BASE_ERROR_CODES,
  betterAuth,
  type BetterAuthPlugin,
  type GenericEndpointContext,
} from "better-auth";
import {
  APIError,
  createAuthEndpoint,
  createAuthMiddleware,
  getSession,
  getSessionFromCtx,
  isAPIError,
  setShouldSkipSessionRefresh,
} from "better-auth/api";
import { getAccountCookie, setAccountCookie } from "better-auth/cookies";
import { nextCookies } from "better-auth/next-js";
import { decryptOAuthToken, setTokenUtil, type OAuth2Tokens } from "better-auth/oauth2";
import { genericOAuth, keycloak } from "better-auth/plugins/generic-oauth";
import { createHash } from "node:crypto";
import { z } from "zod";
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

const REFRESH_REFUSED = "KEYCLOAK_REFRESH_REFUSED";
const RENEWAL_KEPT_MS = 61 * 60 * 1000;
const ENDED_KEPT_MS = 61 * 60 * 1000;
const ENDED_IN_COOKIE = 5;
const SESSION_KEY = /^[\w-]{43}$/;
const RENEWAL_GIVEN_UP_MS = 30 * 1000;
const MIN_TOKEN_LIFE_MS = 5000;

type SharedTokens = Readonly<OAuth2Tokens & { refreshToken: string }>;

interface KeptRenewal {
  tokens: SharedTokens;
  order: number;
}

interface SharedRenewals {
  running: Map<string, Promise<SharedTokens>>;
  kept: Map<string, KeptRenewal>;
  started: number;
}

type Renew = (refreshToken: string) => Promise<OAuth2Tokens>;

const SHARED_RENEWALS = Symbol.for("playground.shared-token-renewals");

const globalStore = globalThis as { [SHARED_RENEWALS]?: SharedRenewals };
const renewals = (globalStore[SHARED_RENEWALS] ??= {
  running: new Map(),
  kept: new Map(),
  started: 0,
});

function renewalKey(refreshToken: string) {
  return createHash("sha256").update(`${keycloakIssuer}\n${refreshToken}`).digest("base64url");
}

export function isExpiring(expiresAt: number | null | undefined) {
  return typeof expiresAt === "number" && expiresAt - Date.now() < MIN_TOKEN_LIFE_MS;
}

export function hasExpired(expiresAt: number | null | undefined) {
  return typeof expiresAt === "number" && expiresAt <= Date.now();
}

function keepRenewal(key: string, renewal: KeptRenewal) {
  const kept = renewals.kept.get(key);
  if (kept && kept.order > renewal.order) return;
  renewals.kept.set(key, renewal);
  setTimeout(() => {
    if (renewals.kept.get(key) === renewal) renewals.kept.delete(key);
  }, RENEWAL_KEPT_MS).unref();
}

function startRenewal(key: string, refreshToken: string, renew: Renew) {
  const order = ++renewals.started;
  const call = renew(refreshToken).then((tokens) =>
    Object.freeze({ ...tokens, refreshToken: tokens.refreshToken ?? refreshToken }),
  );
  const forget = () => {
    clearTimeout(givenUp);
    if (renewals.running.get(key) === call) renewals.running.delete(key);
  };
  const givenUp = setTimeout(forget, RENEWAL_GIVEN_UP_MS).unref();
  renewals.running.set(key, call);
  call.then((tokens) => {
    forget();
    keepRenewal(key, { tokens, order });
  }, forget);
  return call;
}

async function shareRenewal(
  refreshToken: string,
  refusedToken: string | undefined,
  renew: Renew,
): Promise<SharedTokens> {
  const key = renewalKey(refreshToken);
  const kept = renewals.kept.get(key)?.tokens;
  if (kept) {
    const isUsable =
      kept.accessToken !== refusedToken && !isExpiring(kept.accessTokenExpiresAt?.getTime());
    if (isUsable) return kept;
    if (kept.refreshToken !== refreshToken) {
      return shareRenewal(kept.refreshToken, refusedToken, renew);
    }
  }
  return renewals.running.get(key) ?? startRenewal(key, refreshToken, renew);
}

function newestRenewal(refreshToken: string): SharedTokens | null {
  const kept = renewals.kept.get(renewalKey(refreshToken))?.tokens;
  if (!kept) return null;
  const isReplaced = kept.refreshToken !== refreshToken;
  return (isReplaced && newestRenewal(kept.refreshToken)) || kept;
}

const ENDED_SESSIONS = Symbol.for("playground.ended-sessions");

const endedStore = globalThis as { [ENDED_SESSIONS]?: Set<string> };
const endedSessions = (endedStore[ENDED_SESSIONS] ??= new Set());

interface SessionOwner {
  user: { id: string };
}

function sessionKey(token: string) {
  return createHash("sha256").update(token).digest("base64url");
}

function keyOf({ session }: { session: { token: string } }) {
  return sessionKey(session.token);
}

function rememberEnded(session: string) {
  if (endedSessions.has(session)) return;
  endedSessions.add(session);
  setTimeout(() => endedSessions.delete(session), ENDED_KEPT_MS).unref();
}

async function sessionInCookies({ context, getSignedCookie }: GenericEndpointContext) {
  const token = await getSignedCookie(context.authCookies.sessionToken.name, context.secret);
  return token ? sessionKey(token) : null;
}

function endedSessionsCookie({ context }: GenericEndpointContext) {
  return context.createAuthCookie("ended_sessions", { maxAge: ENDED_KEPT_MS / 1000 });
}

async function endsInCookie(ctx: GenericEndpointContext) {
  const list = await ctx.getSignedCookie(endedSessionsCookie(ctx).name, ctx.context.secret);
  return list ? list.split(",").filter((entry) => SESSION_KEY.test(entry)) : [];
}

async function hasEnded(ctx: GenericEndpointContext, session: string) {
  return endedSessions.has(session) || (await endsInCookie(ctx)).includes(session);
}

function logFailure(what: string, error: unknown) {
  console.error(`[auth] ${what}:`, error instanceof Error ? error.name : "unknown error");
}

async function rememberSessionOf(ctx: GenericEndpointContext) {
  try {
    const session = await sessionInCookies(ctx);
    if (session) rememberEnded(session);
  } catch (error) {
    logFailure("Ended session not noted", error);
  }
}

async function endSession(ctx: GenericEndpointContext) {
  try {
    const session = await sessionInCookies(ctx);
    if (!session) return;
    rememberEnded(session);
    const earlier = (await endsInCookie(ctx)).filter((key) => key !== session);
    const newest = [session, ...earlier].slice(0, ENDED_IN_COOKIE);
    const { name, attributes } = endedSessionsCookie(ctx);
    await ctx.setSignedCookie(name, newest.join(), ctx.context.secret, attributes);
  } catch (error) {
    logFailure("Ended session not noted", error);
  }
}

const renewedTokensSchema = z.object({
  accessToken: z.string(),
  refreshToken: z.string(),
  idToken: z.string().nullable(),
  accessTokenExpiresAt: z.date().nullable(),
  refreshTokenExpiresAt: z.date().nullable(),
});

export type RenewedTokens = z.infer<typeof renewedTokensSchema>;

export interface StoredSession {
  user: { id: string; name: string; email: string };
  session: string;
  subject: string | null;
  accessToken: string | null;
  expiresAt: number | null;
}

async function readSession(ctx: GenericEndpointContext) {
  const { context, headers = new Headers() } = ctx;
  await setShouldSkipSessionRefresh(true);
  const session = await getSession()({ method: "GET", context, headers });
  return session && !(await hasEnded(ctx, keyOf(session))) ? session : null;
}

function accountOf<T extends { userId: string }>(
  session: SessionOwner,
  account: T | null,
) {
  return account?.userId === session.user.id ? account : null;
}

type Account = NonNullable<Awaited<ReturnType<typeof getAccountCookie>>>;

interface SignedOutPerson {
  subject: string;
  idToken: string | null;
}

async function idTokenHint({ context }: GenericEndpointContext, account: Account) {
  const refreshToken = await decryptOAuthToken(account.refreshToken ?? "", context);
  return newestRenewal(refreshToken)?.idToken ?? account.idToken ?? null;
}

async function whoSignsOut(ctx: GenericEndpointContext): Promise<SignedOutPerson | null> {
  try {
    const session = await readSession(ctx);
    const account = session && accountOf(session, await getAccountCookie(ctx));
    return account && { subject: account.accountId, idToken: await idTokenHint(ctx, account) };
  } catch (error) {
    logFailure("Signed-out person not read", error);
    return null;
  }
}

function keycloakLogoutUrl(idToken: string | null | undefined) {
  const url = new URL(`${keycloakIssuer}/protocol/openid-connect/logout`);
  url.searchParams.set("client_id", env.KEYCLOAK_CLIENT_ID);
  url.searchParams.set("post_logout_redirect_uri", env.BETTER_AUTH_URL);
  if (idToken) url.searchParams.set("id_token_hint", idToken);
  return url.href;
}

function keycloakSession() {
  const refusals = new WeakSet<object>();
  const signOuts = new WeakMap<object, SignedOutPerson | null>();
  const isSignOut = ({ path }: { path?: string }) => path === "/sign-out";
  const isSignIn = ({ path }: { path?: string }) => path === "/callback/:id";
  const isRenewal = ({ path }: { path?: string }) => path === "/refresh-token";
  const usesTokens = ({ path }: { path?: string }) =>
    path === "/get-access-token" || isRenewal({ path });
  return {
    id: "keycloak-session",
    endpoints: {
      readStored: createAuthEndpoint.serverOnly(
        { method: "GET", requireHeaders: true },
        async (ctx): Promise<StoredSession | null> => {
          const session = await readSession(ctx);
          if (!session) return null;
          const { id, name, email } = session.user;
          const account = accountOf(session, await getAccountCookie(ctx));
          const accessToken = await decryptOAuthToken(account?.accessToken ?? "", ctx.context);
          const expiresAt = account?.accessTokenExpiresAt;
          return {
            user: { id, name, email },
            session: keyOf(session),
            subject: account?.accountId ?? null,
            accessToken: accessToken || null,
            expiresAt: expiresAt ? new Date(expiresAt).getTime() : null,
          };
        },
      ),
      store: createAuthEndpoint.serverOnly(
        {
          method: "POST",
          requireHeaders: true,
          body: z.object({ renewed: renewedTokensSchema.nullable() }),
        },
        async (ctx) => {
          try {
            const session = await getSessionFromCtx(ctx);
            const isOpen = session && !(await hasEnded(ctx, keyOf(session)));
            const account = isOpen && accountOf(session, await getAccountCookie(ctx));
            if (!account) {
              ctx.responseHeaders.delete("set-cookie");
              return;
            }
            const refreshToken = await decryptOAuthToken(account.refreshToken ?? "", ctx.context);
            const tokens = ctx.body.renewed ?? newestRenewal(refreshToken);
            if (!tokens) return;
            await setAccountCookie(ctx, {
              ...account,
              accessToken: await setTokenUtil(tokens.accessToken, ctx.context),
              accessTokenExpiresAt: tokens.accessTokenExpiresAt,
              refreshToken: await setTokenUtil(tokens.refreshToken, ctx.context),
              refreshTokenExpiresAt: tokens.refreshTokenExpiresAt ?? account.refreshTokenExpiresAt,
              idToken: tokens.idToken ?? account.idToken,
            });
          } catch (error) {
            ctx.responseHeaders.delete("set-cookie");
            throw error;
          }
        },
      ),
      end: createAuthEndpoint.serverOnly({ method: "POST", requireHeaders: true }, rememberSessionOf),
      hasEnded: createAuthEndpoint.serverOnly(
        { method: "GET", requireHeaders: true },
        async (ctx) => {
          const session = await sessionInCookies(ctx);
          return session !== null && (await hasEnded(ctx, session));
        },
      ),
    },
    hooks: {
      before: [
        {
          matcher: isSignOut,
          handler: createAuthMiddleware(async (ctx) => {
            signOuts.set(ctx.context, await whoSignsOut(ctx));
            await endSession(ctx);
          }),
        },
        {
          matcher: usesTokens,
          handler: createAuthMiddleware(async (ctx) => {
            const { context, path, query } = ctx;
            const session = await readSession(ctx);
            if (!session) throw new APIError("UNAUTHORIZED");
            if (!accountOf(session, await getAccountCookie(ctx))) {
              throw APIError.from("BAD_REQUEST", BASE_ERROR_CODES.ACCOUNT_NOT_FOUND);
            }
            const refusedToken = isRenewal({ path }) ? query?.refusedToken : undefined;
            context.socialProviders = context.socialProviders.map((provider) => ({
              ...provider,
              refreshAccessToken: async (refreshToken, ctx) => {
                try {
                  return await shareRenewal(refreshToken, refusedToken, (token) =>
                    provider.refreshAccessToken!(token, ctx),
                  );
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
          matcher: isSignOut,
          handler: createAuthMiddleware(async ({ context }) => {
            const person = signOuts.get(context);
            return {
              success: true,
              url: keycloakLogoutUrl(person?.idToken),
              redirect: true,
              subject: person?.subject ?? null,
            };
          }),
        },
        {
          matcher: isSignIn,
          handler: createAuthMiddleware(async (ctx) => {
            if (ctx.context.newSession) await endSession(ctx);
          }),
        },
        {
          matcher: ({ path }) => path === "/get-session",
          handler: createAuthMiddleware(async (ctx) => {
            const { returned, session, responseHeaders } = ctx.context;
            const isOver =
              returned === null || (session && (await hasEnded(ctx, keyOf(session))));
            if (isOver) {
              responseHeaders?.delete("set-cookie");
              return null;
            }
            if (!session) return;
            const account = accountOf(session, await getAccountCookie(ctx));
            return { ...session, subject: account?.accountId ?? null };
          }),
        },
        {
          matcher: isRenewal,
          handler: createAuthMiddleware(async ({ context }) => {
            context.responseHeaders?.delete("set-cookie");
          }),
        },
        {
          matcher: usesTokens,
          handler: createAuthMiddleware(async ({ context }) => {
            if (refusals.has(context)) {
              throw APIError.from("UNAUTHORIZED", {
                code: REFRESH_REFUSED,
                message: "Keycloak refused the refresh token",
              });
            }
          }),
        },
      ],
    },
  } satisfies BetterAuthPlugin;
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
    "/revoke-session",
    "/revoke-sessions",
    "/revoke-other-sessions",
    "/update-user",
    "/update-session",
    "/link-social",
    "/unlink-account",
    "/verify-password",
    "/change-email",
    "/change-password",
    "/delete-user",
    "/delete-user/callback",
    "/sign-in/email",
    "/sign-up/email",
    "/send-verification-email",
    "/verify-email",
    "/request-password-reset",
    "/reset-password",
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
    keycloakSession(),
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

export async function renewKeycloakTokens(
  headers: Headers,
  refusedToken?: string,
): Promise<RenewedTokens> {
  const tokens = await withinKeycloakTimeout(
    auth.api.refreshToken({
      headers,
      body: { useAccountCookie: true },
      query: { provider: "keycloak", refusedToken },
    }),
  );
  return {
    accessToken: tokens.accessToken ?? "",
    refreshToken: tokens.refreshToken,
    idToken: tokens.idToken ?? null,
    accessTokenExpiresAt: tokens.accessTokenExpiresAt ?? null,
    refreshTokenExpiresAt: tokens.refreshTokenExpiresAt ?? null,
  };
}

export function readStoredSession(headers: Headers): Promise<StoredSession | null> {
  return auth.api.readStored({ headers });
}

export async function storeSession(headers: Headers, renewed: RenewedTokens | null): Promise<void> {
  await auth.api.store({ headers, body: { renewed } });
}

export async function rememberSessionEnd(headers: Headers): Promise<void> {
  await auth.api.end({ headers });
}

export function hasSessionEnded(headers: Headers): Promise<boolean> {
  return auth.api.hasEnded({ headers });
}

const SESSION_ENDING_CODES: (string | undefined)[] = [
  REFRESH_REFUSED,
  BASE_ERROR_CODES.ACCOUNT_NOT_FOUND.code,
  "REFRESH_TOKEN_NOT_FOUND",
];

export function isSessionEnding(status: number, code: string | undefined) {
  return status === 401 || SESSION_ENDING_CODES.includes(code);
}

export function endsSession(error: unknown) {
  return isAPIError(error) && isSessionEnding(error.statusCode, error.body?.code);
}
