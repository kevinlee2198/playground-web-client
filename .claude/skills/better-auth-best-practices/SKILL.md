---
name: better-auth-best-practices
description: How Better Auth is configured and used in this project. Use when working on authentication, sessions, OAuth, sign-in/sign-out, or any auth-related code. Also trigger when you see imports from "better-auth" or changes to auth.ts / auth-client.ts.
---

# Better Auth in This Project

This project uses Better Auth with Keycloak OAuth in a **stateless, database-less** configuration. Sessions live entirely in encrypted cookies (JWE) — there is no session database table.

## Looking Up Better Auth Documentation

Use the `mcp__better-auth__search_docs` and `mcp__better-auth__get_doc` tools (resolve the installed version through `get_doc` with path `/llms.txt` first). Do not rely on memorized API signatures — check the docs and the installed source in `node_modules/better-auth/dist`.

## Project Auth Architecture

**Server config** (`src/lib/auth.ts`):
- Keycloak via the `genericOAuth` plugin's `keycloak()` helper, which registers it as a social provider (public client, PKCE by default, no client secret, `disableProviderLogout: true` because the app builds its own Keycloak logout URL)
- Without a database Better Auth turns on the JWE cookie cache, cookie OAuth state and `storeAccountCookie` itself; the config sets only the cookie lifetime: one hour, renewed once the cookie is five minutes old
- It also still keeps users, accounts and sessions in process memory. A `user.create.after` hook deletes each user and its account as soon as they are committed, before a simultaneous sign-in of the same person can find them; a `session.create.after` hook deletes the session created after that. The cookies are the only state: an expired session cannot come back, a new sign-in takes the name and email Keycloak has now, and a reused email never links to someone else. Implicit account linking is off, so a sign-in that still finds another person stored with its email fails with `account_not_linked` instead of joining them
- A `hooks.before` refuses `/sign-in/social` with a posted `idToken` (404 `ID_TOKEN_NOT_SUPPORTED`): `genericOAuth` gives Keycloak that sign-in, which skips PKCE, state and nonce, and has no option to turn it off
- `disabledPaths` answers 404 for routes the browser never needs: `/refresh-token`, `/account-info`, `/list-accounts`, `/list-sessions` hand out tokens or account data; `/update-user`, `/update-session`, `/link-social`, `/unlink-account` would change the identity Keycloak gave. The proxy needs `/get-session` and `/get-access-token` through the handler, so those stay
- Rate limiting (on in production only) is off for `/sign-in/social` (it only starts the Keycloak redirect) and for `/get-session` and `/get-access-token`, which the proxy calls on every page request without the visitor's address
- Discovery runs when the server starts; if Keycloak is down, the provider is retried on requests that name it (`getKeycloakTokens` and the proxy do)
- `nextCookies()` plugin — must be last in the plugins array

**Proxy** (`src/proxy.ts`): on every page GET with a session cookie, soft navigations and prefetches included, it calls `/get-session` and then `/get-access-token` through `auth.handler` and sets the renewed cookies on the response and on the request before next-intl copies its headers (deletions too: `Max-Age=0` to the browser, removed from the render's cookies; it parses with Better Auth's `parseSetCookieHeader` because Next's parser drops `Max-Age=0`), so the render never refreshes when the proxy succeeded. It uses the handler because through `auth.api`, `nextCookies()` would write with `cookies()`, which in a proxy replaces the response's Set-Cookie headers (the locale cookie). The token call times out after five seconds, so a page still renders when Keycloak hangs.

**Client config** (`src/lib/auth-client.ts`):
- `createAuthClient()` with no plugins
- Exports: `signIn`, `signUp`, `signOut`, `useSession` (the library's own; it renders the server snapshot during hydration)
- Sign in with `signInWithKeycloak()`, which calls `signIn.social({ provider: "keycloak", callbackURL: window.location.href })`; the callback address is `/api/auth/callback/keycloak`

## Auth Patterns

**Server-side session access:**
```typescript
import { auth } from "@/lib/auth";
import { headers } from "next/headers";

const session = await auth.api.getSession({ headers: await headers() });
```

**Client-side session access:**
```typescript
import { useSession } from "@/lib/auth-client";

const { data: session } = useSession();
```

**Getting the OAuth access token** (for forwarding to backend APIs):
```typescript
import { getKeycloakTokens } from "@/lib/auth";

const tokenResponse = await getKeycloakTokens(await headers());
const accessToken = tokenResponse.accessToken;
```

It reads the `account_data` cookie (`useAccountCookie: true`); Better Auth 1.7 rejects `{ providerId }`, and the callers catch errors, so a wrong body loses the token silently. It throws `PROVIDER_NOT_SUPPORTED` while Keycloak has been unreachable since start-up and `KEYCLOAK_TIMEOUT` when a refresh takes over five seconds; `authQuery` rethrows both (`KEYCLOAK_UNAVAILABLE`) instead of asking the backend anonymously, so neither signs anyone out. A refused refresh and one that fails because Keycloak went down while the app runs both come back as `FAILED_TO_GET_ACCESS_TOKEN` (Better Auth drops the cause), so the second still signs the person out.

This pattern is used in `src/lib/graphql-request.ts` to attach Bearer tokens to GraphQL requests via `authQuery` / `authMutate`.

## Key Constraints

- No database — don't use features that require database persistence (e.g., `emailAndPassword`, database-backed sessions, user management tables)
- Cookie-only sessions — session data is limited to what fits in a JWE cookie
- Keycloak is the sole identity provider — user management happens in Keycloak, not in the app
- `nextCookies()` is a server plugin and must always be the last plugin in the server plugin array
