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
- `disabledPaths` answers 404 for routes the browser never needs: `/refresh-token`, `/account-info`, `/list-accounts`, `/list-sessions` hand out tokens or account data; `/revoke-session`, `/revoke-sessions`, `/revoke-other-sessions` have no stored sessions to act on; `/update-user`, `/update-session`, `/link-social`, `/unlink-account` would change the identity Keycloak gave; `/sign-in/email`, `/sign-up/email`, `/send-verification-email`, `/verify-email`, `/verify-password`, `/change-email`, `/change-password`, `/request-password-reset`, `/reset-password`, `/delete-user`, `/delete-user/callback` belong to e-mail and password accounts, which this app does not have, and could write or delete session cookies. `/reset-password/:token` cannot be closed this way (the whole path is compared); it only redirects back with an error and sends no cookie. The proxy needs `/get-session` and `/get-access-token` through the handler, so those stay. A disabled path is closed only over HTTP: server code still calls `auth.api.refreshToken`
- Rate limiting (on in production only) is off for `/sign-in/social` (it only starts the Keycloak redirect) and for `/get-session` and `/get-access-token`, which the proxy calls on every page request without the visitor's address
- Discovery runs when the server starts; if Keycloak is down, the provider is retried on requests that name it (`getKeycloakTokens` and the proxy do)
- The project's own plugin `keycloakSession()` (in the same file) holds the rules for a session's tokens:
  - **One renewal per refresh token.** Requests that carry the same refresh token share one call to Keycloak, and its result is kept in process memory for 61 minutes, so a later request with the old cookie gets the same tokens instead of spending the refresh token again
  - **A refused refresh has its own code.** When Keycloak answers `invalid_grant`, `/get-access-token` and `/refresh-token` fail with 401 `KEYCLOAK_REFRESH_REFUSED`. `endsSession(error)` and `isSessionEnding(status, code)` say whether a failure means the session is over (that code, a 401, a missing account or refresh token); every other failure is an outage and signs nobody out
  - **An ended session stays ended.** Each session is known by its key, a hash of the token in its `session_token` cookie. Sign-out, a new sign-in that replaces a session, and the proxy ending a refused session are remembered per process for 61 minutes. The first two also stand in the signed cookie `ended_sessions` (the newest five, 61 minutes), which outlasts a restart. An ended session reads as no session, and nothing stores cookies for it, so a slow request cannot bring it back
  - **Four server-only endpoints**, reached through the helpers `readStoredSession(headers)`, `storeSession(headers, renewed)`, `rememberSessionEnd(headers)` and `hasSessionEnded(headers)`: read the session and its access token without writing a cookie; write the account cookie with renewed tokens; remember that the proxy ended a refused session, which writes no cookie; say whether the session has ended
  - **Only `/sign-out` deletes session cookies.** `/get-session` sends no cookies when it finds nobody: the library would delete them all, with the state of a sign-in in progress
- `nextCookies()` plugin — must be last in the plugins array

**Proxy** (`src/proxy.ts`): on every page GET with a session cookie, soft navigations and prefetches included, it calls `/get-session` and then `/get-access-token` through `auth.handler` and sets the renewed cookies on the response and on the request before next-intl copies its headers (a cookie part that is no longer needed is deleted too: `Max-Age=0` to the browser, removed from the render's cookies; it parses with Better Auth's `parseSetCookieHeader` because Next's parser drops `Max-Age=0`), so the render has fresh cookies; a render itself never refreshes. It uses the handler because through `auth.api`, `nextCookies()` would write with `cookies()`, which in a proxy replaces the response's Set-Cookie headers (the locale cookie). The token call times out after five seconds, so a page still renders when Keycloak hangs. When Keycloak refuses the renewal, that request renders for a visitor; only a full page load (`Sec-Fetch-Dest: document`, or no such header) also remembers the session as ended. The proxy never deletes the session: a late deletion would hit a newer sign-in. After the token call the proxy asks once more whether the session has ended; if it has, or if that cannot be checked, it sends no auth cookies.

**Client config** (`src/lib/auth-client.ts`):
- `createAuthClient()` with no plugins
- Exports: `signIn`, `signUp`, `signOut`, `useSession` (the library's own; it renders the server snapshot during hydration)
- Sign in with `signInWithKeycloak()`, which calls `signIn.social({ provider: "keycloak", callbackURL: window.location.href })`; the callback address is `/api/auth/callback/keycloak`

## Auth Patterns

**Server-side session access:**
```typescript
import { currentSession } from "@/lib/graphql/access-token";

const session = await currentSession(); // { user, session, subject, accessToken, expiresAt } or null
```

It writes no cookies. Do not call `auth.api.getSession` in `src/`: in a server action it writes cookies when it extends the session, and that renders the page again.

In a render it shares one answer with `readToken()`, and is null for a refused session. Pages do not call it; they return `pageFor("person" | "anyone", render)` (`src/components/playground/page-for.tsx`), and a `loading.tsx` above a page for a person returns `loadingForPerson(skeleton)`. The settings' layout hides its side navigation from a visitor with a `:has()` rule on the sign-in state; that rule depends on `cacheComponents` being off, because Next would otherwise keep an earlier page's sign-in state in the document, hidden.

**Client-side session access:**
```typescript
import { useSession } from "@/lib/auth-client";

const { data: session } = useSession();
```

**Getting the access token** (for a request to the backend):
```typescript
import { readToken } from "@/lib/graphql/access-token";

const token = await readToken();
// { kind: "token", token, expiresAt, subject, session, name, keep } | { kind: "noSession" } | { kind: "refused", session } | { kind: "unavailable", viewer }
```

- `refused` means the session is over (`SignedOutError` in the request helpers); it is only said outside a render, and in a render such a session is `noSession`. `unavailable` means Keycloak or the cookies could not be read just now; its `viewer` is the person when only the token could not be fetched, null when the cookies could not be read. Neither sends anything, and neither signs anyone out
- A server action or route handler renews a token that is about to run out; a render cannot store cookies, so it uses the token it has, and reports `unavailable` when that had expired at its first question; the first answer stands for the whole render
- Call the token's `keep()` only after the server has accepted the token. It is the only place where an action stores the session, and it renews a token that ran out meanwhile
- The GraphQL helpers do all of this themselves; see "Authentication" and "GraphQL" in `CLAUDE.md` before calling `readToken()` directly
- `getKeycloakTokens(headers)` from `@/lib/auth` is only for the sign-out address (`src/components/auth/actions.ts`). It throws `KEYCLOAK_TIMEOUT` when Keycloak takes over five seconds. Its body must be `{ useAccountCookie: true }`: Better Auth 1.7 rejects `{ providerId }`
- The Sign Out button's action is the only action that signs anyone out

## Key Constraints

- No database — don't use features that require database persistence (e.g., `emailAndPassword`, database-backed sessions, user management tables)
- Cookie-only sessions — session data is limited to what fits in a JWE cookie
- Keycloak is the sole identity provider — user management happens in Keycloak, not in the app
- `nextCookies()` is a server plugin and must always be the last plugin in the server plugin array
