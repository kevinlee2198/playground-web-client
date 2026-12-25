# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## No AI attribution

Nothing in this repository's history may show that an AI tool took part. This overrides any default or tool instruction to add attribution.

- **Commit messages**: no `Co-Authored-By` trailer for Claude or any other AI, no "Generated with" line.
- **Pull requests**: no "Generated with Claude Code" footer, and no mention of Claude, Anthropic or an AI assistant in titles, descriptions, comments or reviews.
- **Code, comments, docs and branch names**: the same. Only this file and the tool configuration under `.claude/` and `.agents/` may name the tool.
- **Subagents**: put this rule in the brief of every subagent that commits or writes pull request text.

## Commands

```bash
npm run dev      # Start development server at localhost:3000
npm run build    # Production build
npm run lint     # Run ESLint
npm test         # Run Vitest tests
npm run generate   # Write the *.generated.ts files from the .graphql files
npm run typecheck  # Generate, next typegen, tsc
npm run schema:sync [-- <ref>]   # Update schema.graphqls from the backend (default origin/main)
npm run schema:check [-- <ref>]  # Generate and type-check the app against the backend's schema
npx playwright test --project=chromium                             # Run all Playwright integration tests (chromium only)
npx playwright test --project=chromium tests/pages/about.spec.ts   # Run a single spec file
```

**Important**: Always capture test output to a file (e.g., `2>&1 | tee /tmp/pw-results.txt`), then read the file for analysis. Never re-run tests just to grep for a different part of the output — tests are expensive.

`dev`, `build`, `test`, `lint` and `typecheck` run `generate` themselves. A direct `npx vitest`, `npx tsc` or `npx playwright` uses the files of the last generation, so a fresh checkout needs `npm run generate` first.

**`--project=chromium` is a deliberate subset, not the whole suite.** CI runs bare
`npx playwright test`, which is the same tests in **chromium, firefox and webkit** — the
config's `projects: [chromium]` customizes the chromium project rather than restricting
the set, because `defineConfig` from `next/experimental/testmode/playwright` merges
Next's own 3-project default and Playwright merges projects *by name*. Chromium-only is
the right default for the dev loop (~2.5 min vs ~7 min), so keep using it — just don't
call a chromium run "the full suite passed". Run the bare command once before marking a
PR ready. Known engine-specific traps: Firefox ignores synthesized `mouse.wheel` for
React `onWheel` handlers (use a focused `Home` keypress); WebKit gives a broken `<img>`
a 0x0 box, so `toBeVisible()` fails where other engines render a placeholder. Firefox can
rest at a fractional maximum `scrollTop` while `scrollHeight` and `clientHeight` are whole
numbers, so "scrolled to the end" means the difference is under 1px, not exactly 0.

### Unit Tests (Vitest)

Tests use Vitest with `@testing-library/react` and jsdom. Avoid installing additional test packages — use what's already available (e.g., `fireEvent` from `@testing-library/react` instead of `@testing-library/user-event`). Test files live in `__tests__/` and use `.test.ts(x)`.

### Integration Tests (Playwright)

End-to-end tests use Playwright with Next.js experimental `testProxy` mode (`next/experimental/testmode/playwright`). No real backend needed — handlers registered with the `next` fixture's `next.onFetch()` answer the server-side `fetch()` calls via a proxy. There is no mocking library (MSW was removed).

- **Config**: `playwright.config.ts` — imports `defineConfig` from `next/experimental/testmode/playwright`
- **Test files**: `tests/**/*.spec.ts`
- **Fixtures**: `tests/fixtures/` — auth cookie forging, the default backend answers, mock data factories
- **Auth mocking**: Forges real Better Auth JWE cookies so server components authenticate correctly
- **Typed requests are strict**: answer each one with `next.onFetch(answer(SomeDocument, (variables) => ({ data })))` (`tests/fixtures/graphql-mock.ts`). It matches on the operation name; the variables and the data are typed. There are no default answers for typed requests, except the header's two (`CurrentUser` and `Notifications`), which the `next` fixture registers. The test fails at the end when a typed request had no answer, when an `answer` was never used, or when its resolver threw; pass `{ optional: true }` as the third argument when a request may or may not happen. The newest answer for an operation wins. Return a `Response` to answer with another status. A test must wait for the result of its last request before it ends, or the strict check cannot see that request
- **Live events**: a WebSocket mock sends `eventPayload(SomeDocument, data)` as the payload of a `next` message, so the event is typed too
- **Mock factories** for typed requests return fragment types and take `Partial<Fragment>` overrides
- **Requests not yet converted** keep the older helpers, which are being removed: `answerGraphQL(({ field, query }) => body)` for one test, `withMeGuard()` / `withMeGuardMap()` to keep answering `me`, and the defaults in `tests/fixtures/graphql-handlers.ts`, chosen by field name. Handlers are tried newest first; one that returns `undefined` lets the earlier ones answer. None of them ever answers a typed request
- **Never parse `request.json()` or match the `/graphql` URL in a spec**; `graphql-mock.ts` is the only place that reads a GraphQL request
- **`"continue"`**: a handler may return `"continue"` to let the real request through (the defaults do this for everything that is not GraphQL). It fails for a server-side request with a body, such as a POST: Next's test mode has already read the body and cannot send it again. Forward such a request with `fetch(request)` from the handler instead (see `tests/navigation/auth.spec.ts`)

**How testProxy works**: When a test runs, the Playwright fixture injects `Next-Test-Proxy-Port` headers into browser requests. Next.js sees these headers and routes its server-side fetches through a proxy where the test's `next.onFetch` handlers answer them. The same handlers also answer the browser's cross-origin `fetch()` calls (for example a client-side GraphQL request); navigations, same-origin requests and other resource types go straight through.

**Critical limitation**: The proxy only intercepts fetches for requests with the test header. Playwright's `webServer.url` health check does NOT go through the proxy. If the health check URL hits a page that makes server-side fetches to an unavailable backend, it returns 500 and Playwright times out (it requires 2xx/3xx/400-403). The `webServer.url` must point to an endpoint that responds without a backend (e.g., `/api/health`).

### Debugging with the Playwright MCP plugin

When a test assertion fails for an unclear reason, use the `playwright` plugin's browser tools to open the page and inspect the accessibility snapshot, console and network requests. That is faster than re-running the test with different assertions.

## Spec-Driven Development

For multi-step features, write requirements and a design before implementing, using the agents below.

### Agent-Based Workflow

This project uses specialized subagents for structured feature development. Agents are defined in `.claude/agents/`.

**Workflow order:**

1. **requirements** (opus) - Product manager that interviews you about the feature and writes requirements
2. **/web-design-guidelines** - Review requirements against Web Interface Guidelines for accessibility, touch, animation, and copy compliance. Fix issues before design begins
3. **design** (opus) - Principal engineer that creates implementation design from requirements
4. **adversarial-reviewer** (opus) - Antagonistic review of the design to find flaws, race conditions, and edge cases. Update the design with fixes before implementation
5. **implementation** (opus) - Frontend engineer that implements the design
6. **qa** (opus) - Verifies implementation matches requirements, runs build/lint
7. **debugger** (opus) - Troubleshoots issues when they arise

For code review, use the plugin agents: `pr-review-toolkit:code-reviewer`, `pr-review-toolkit:code-simplifier`, etc.

For comments, see the `no-comments` skill (`/no-comments`); what may stay is listed in `.claude/agents/comment-sicko.md`.

**Required skills for implementation and review:**

- **/vercel-react-best-practices** — Must be invoked before writing or reviewing React/Next.js code. Covers server/client boundaries, parallel data fetching, serialization, stable callbacks, input validation in server actions, and performance patterns.
- **/web-design-guidelines** — Must be invoked when writing or reviewing UI components. Covers accessibility (ARIA, keyboard, focus, semantics), heading hierarchy, form patterns, animation (`prefers-reduced-motion`), and typography.
- **/frontend-design:frontend-design** — Anthropic's official `frontend-design` plugin (enabled in `.claude/settings.json`). Must be invoked when designing a new screen or component, or reshaping how an existing one looks. Covers visual direction: layout, hierarchy, typography, spacing and motion choices that don't read as templated defaults. Apply it inside this app's design system (shadcn `base-vega`, the Typography components, the Tailwind theme variables); it does not license a new look per feature. Not needed for logic-only changes or refactors that leave the UI as it is.

Review subagents should use them as part of their review criteria. The `implementation` and `qa` agents have no Skill tool, so give them the paths of the relevant `SKILL.md` files in the brief and have them read those first. The `frontend-design` skill is not a file in this repo: the session that dispatches the work invokes it and writes the resulting direction into the design document or the brief.

**Specifications directory:** `.claudedoc/<feature-name>/`

- `requirements.md` - Functional requirements from requirements agent
- `design.md` - Technical design from design agent
- `qa-report.md` - Verification report from QA agent

## App-wide rules

These hold on every screen. New and changed code follows them; existing code is being brought in line. A feature that has to break one says so in its design, with the reason.

- **The person's next step.** Add a separate outcome, message, state or setting only where the person's next step differs and the app cannot take that step for them. Otherwise use the general one.
- **Explicit types.** Simplify by removing cases nobody reads, never by turning types into codes, strings to parse or field/value pairs. The one exception is what a person may do, which has one general shape for every kind of thing.

**After an action** a person meets one of these, and nothing else:

1. It worked. The screen shows the change; add a message only if nothing else on the screen changes.
2. Something they entered must be fixed: one sentence.
3. They are not signed in: "Sign in, then try again."
4. It can't be done, whether not allowed, gone, full or archived: one sentence for all of these, and the app reads the page again by itself.
5. Something went wrong or no answer came: "Something went wrong. Try again." Do not reload the page.
6. Too many in a short time: one sentence, without a countdown.
7. It worked for some people only: name those who were left out.

Tell these apart by type. No screen or action branches on a code or a text, and the server's `message` is never shown. Only `src/lib/graphql` reads an error's classification.

- **Forms.** A failed action keeps everything the person entered. A form sends one save at a time, and only the fields the person changed since it opened. A value may show in its own field while it is being saved; the rest of the screen changes when the server has answered.
- **Two people at once.** The last save wins, without a version check or a conflict message. "+" and "−" on a counted number send an amount to add, never the new total.
- **Creating something** sends a `requestId` where the input has one, and keeps it for every retry.
- **Live events** carry the current state. Replace the whole thing the event is about, and never combine old and new parts. Ignore an event with a lower `revision` than the one shown. In a list, replace the entry with the same id or add it.
- **Loading** a page or list ends in its content, "nothing here" (`Empty`), "couldn't load" with Retry (`LoadError`, `PageLoadError`), "sign in" (`SignInState`) or not found. Something hidden from the person looks the same as something that does not exist.
- **Reading in the browser.** After the page has loaded, a component reads with a GET route handler, never with a server action, and shows loading with plain state, never by awaiting in a transition. Server actions are for changes. Next runs actions one at a time, and a transition waits for every other one that is still awaiting, so either would hold back what a person presses. If the page can read it on the server, do that instead. The one exception is the link preview (`resolveUrl`): it checks something the person entered, so it is sent like a change. The live connection's token also comes from a route handler, but with a POST.
- **Lists.** Never count or filter only the entries loaded so far; ask the server.
- **Permissions.** Show a button only if the server says the person may use it. Never work that out from a role.
- **Scores.** A score nobody entered is shown as missing, never as 0–0. A tie is a result.
- **Nothing without a reader.** Request only fields the app reads, and offer a setting only if it changes something. Remove what your change leaves unread.
- **Texts and dates.** General texts live under `common` in the messages file; a special one needs a reason. Format dates with next-intl's formatter, and a game's date with `formatGameDate`, which keeps a day without a time the same in every time zone.
- **Tests.** Test a behaviour once, at the lowest level that can see it. Who may see or do something may be tested again in the browser.

## Architecture

This is a Next.js 16 application using the App Router with TypeScript strict mode.

### Directory Structure

- `src/app/[locale]/` - Dynamic language routing (i18n). All pages are nested under a `[locale]` segment.
- `src/components/ui/` - shadcn/ui components (`base-vega` style with Lucide icons)
- `src/components/playground/` - App-specific components (navbar, footer)
- `src/components/auth/` - Authentication UI components
- `src/lib/` - Utilities, auth config, GraphQL client, i18n helpers
- `messages/{locale}.json` - i18n JSON dictionary files (currently English only)

### Key Patterns

**Server vs Client Components**:

- Default to Server Components - Only use Client Components when you need interactivity

**Authentication**: Better Auth with Keycloak OAuth (PKCE flow, stateless/database-less). Session stored in JWE cookies. Keycloak access tokens (JWTs) and refresh tokens are stored in an encrypted `account_data` cookie — there is no database.

- Server-side: `currentSession()` from `@/lib/graphql/access-token`. It writes no cookies and returns `{ user, session, subject, accessToken, expiresAt }` or null, where `session` is a digest that names this sign-in. A page does not call it: every page with anything personal returns `pageFor("person" | "anyone", render)` (`src/components/playground/page-for.tsx`), which hands `render` the viewer, `{ subject, session, name }`, or null for `anyone`. Without a person, `"person"` shows the sign-in state at the same address, and a `loading.tsx` above such a page returns `loadingForPerson(skeleton)`, so a visitor never sees the skeleton; `generateMetadata` uses `asViewer`. A layout never decides by the person: a link below it does not render it again. Do not call `auth.api.getSession` in `src/`: in a server action it writes cookies when it extends the session, which renders the page again
- Client-side: `useSession()` from `@/lib/auth-client` is who is signed in now; its `subject` names the person. `usePageSubject()` (`src/components/auth/page-person.tsx`) is the person the page was rendered for. When another person is here, or the page's person has pressed Sign Out, the tab loads anew by itself; never react to that in a component
- Access token: `readToken()` from `@/lib/graphql/access-token` says `token`, `noSession`, `refused` or `unavailable` (with the `viewer` when only the token is missing, and `viewer: null` when the session cannot be read). Every GraphQL request goes through `exchange` (`src/lib/graphql/exchange.ts`), which uses it and never throws: it says what came back as `answer`, `notAccepted`, `signedOut`, `someoneElse`, `unavailable` or `unanswered`. `authRequest`, `authQuery` and `authMutate` are built on it and throw for everything but an answer: without a session a read is sent without a token and a mutation is not sent (`SignedOutError`); for `refused` (`SignedOutError`, only in actions and route handlers, not in `after()`) and `unavailable` nothing is sent. `change` and `readFor` are built on it too and never throw. **All of one render shares one answer**: `readToken()` and `currentSession()` ask once per render, and a refused session counts as none there, so its reads are sent without a token. An action or a route handler asks anew each time. Call the token's `keep()` only once the server has accepted the token; it is the only place where an action stores the session, and it renews a token that ran out meanwhile. `exchange` does this for every GraphQL request. Never log, throw or return a whole `Exchange` or `TokenResult`: one holds the session's key, the other the token. The live connection gets its token with `readLiveToken()` (`src/lib/graphql/live-token.ts`) from `POST /api/live-token`; it is a POST because the answer is a credential. The route calls `keep()` at once, because the backend sees the token only on the socket
- **Session and token refresh**: an hour without activity signs a person out. On every page request, soft navigations included, `src/proxy.ts` renews the session cookies, refreshes an expired access token and hands the new cookies to that request's render. A render never refreshes; server actions and route handlers do, through `readToken()`. Requests with the same refresh token share one renewal. When Keycloak refuses a renewal while a page renders, the page renders for a visitor, and the next full page load, which the tab makes by itself after a link, ends the session: the server process remembers the end and leaves the cookies alone, because a deletion that arrives late would delete a newer sign-in. When it refuses one during an action's GraphQL request, the session ends at once. Only the Sign Out button deletes the session cookies, through the library's `/sign-out`, whose answer leads on to Keycloak's logout. Pages of that person load anew in every tab. A page whose session ran out by itself is left alone. No server action signs anyone out. A session that was signed out, replaced by a new sign-in, ended by the proxy or found refused by a GraphQL request stays ended: the server process remembers it for 61 minutes, so a slow action cannot bring it back. The first two also stand in the signed cookie `ended_sessions`, which outlasts a restart. After its token call the proxy asks once more whether the session has ended, and sends no auth cookies if it has or if that cannot be checked. Token calls to Keycloak time out after 5 seconds with `KEYCLOAK_TIMEOUT` (the sign-in code exchange has no timeout).
- Sign-in: `signInWithKeycloak()` from `@/lib/auth-client`; Keycloak redirects back to `/api/auth/callback/keycloak`.

**GraphQL** (`src/lib/graphql/`): operations are `.graphql` files. GraphQL Code Generator (`codegen.ts`) turns each `x.graphql` into a git-ignored `x.generated.ts` beside it, with the types and one plain string per operation. Queries are sent to a spring-boot graphql server.

To add an operation:

1. Write it in a `.graphql` file beside its only caller, or, for a read in the browser, in its folder under `src/app/api/read/`, with a unique PascalCase name and a variable for every value that can vary. Put a fragment beside the component that renders it; `src/graphql/` is only for fragments without a single owner (`UserRef`, `ErrorFields`). Select `__typename` on every union and interface.
2. Run `npm run generate` (`npm run dev` watches). A misspelt field stops it with the file and line.
3. A page reads with `readFor("person" | "anyone", SomeDocument, variables, pick)` (`src/lib/graphql/read-for.ts`). It never throws and says `loaded`, `signIn`, `notFound` or `failed`; for `"person"` nothing is sent without a session. Send a mutation not yet converted with `authRequest(SomeDocument, variables, options)`; some reads not yet converted use it too. `authRequest` adds the Bearer token when there is a session. Without one, `authRequest` sends a read without a token, and does not send a mutation but throws `SignedOutError`. `request(...)` never reads cookies, and is for reads only. Import documents and types straight from `./x.generated`, enums from `@/graphql/enums.generated`.
4. Mutations: a server action takes the page's `owner` and returns `change(owner, SomeDocument, variables)` (`src/lib/graphql/change.ts`). The union has its `…Response` and, as the action needs, `RefusedError`, `InputError` and `RateLimitedError`. Select `__typename` and, on each error, `reference` and never `message`; it does not compile otherwise. Select nothing else that nobody reads. `change` reads the page again after a `RefusedError`; call `refresh()` yourself when it worked and the screen must show the change. A component calls the action only through `useChange()` (`src/hooks/use-change.ts`), as `send((owner) => someAction(owner, id))`: the hook takes the owner from `usePageSubject()` and shows the shared sentences of `common.outcomes`. Add an `input` handler exactly when the union has an `InputError`, `readAgain` when the component loads data of its own, which `refresh()` does not reach, and `worked` only when the screen has something to do, such as closing a dialog. `endGame` is the example. A mutation whose union still has other error types uses `mutationResult(response, field, successType)`, or `mutationUnion(response, field)` for several outcomes, until it is converted: spread `ErrorFields` on `Error`, and `AuthorizationErrorFields` on `AuthorizationError` when the union has one; `mutationResult` does not compile without them. Do not return the failure's `error` member to the browser; pick the fields the caller needs.
5. Reads in the browser: a folder `src/app/api/read/<name>/` with the operation, a `route.ts` (`export const GET = readRoute(…)`) and the component's function (`readFrom<typeof GET>(path)`, `src/lib/read-from.ts`), which never throws. `pick` returns the field that was asked for. If it is null, the result is `notFound` when the server gave no error or only `NOT_FOUND` and `FORBIDDEN`, and `failed` otherwise. If there is data as well as errors, show the data; the errors are already logged with the operation name. Ignore an answer that no longer belongs to what is on the screen. A list whose first page comes from the server and that changes only by loading more or by a new first page uses `useNextPages` (`src/hooks/use-next-pages.ts`). If it loads more when its end comes into view, it ends with `EndOfList` (`src/components/playground/end-of-list.tsx`), which also shows loading and failure. With a "Load More" button, show the failure with `LoadError`. Only `CurrentUserProvider` (`src/components/auth/current-user.tsx`) reacts to `signIn` by checking who is here. With `authRequest` or `request`, treat a null field as a failed read, unless the `errors` beside it say that the thing was not found. The game page, not yet converted, still shows "not found" for every null game.
6. Subscriptions: `subscribeLive(client, SomeDocument, variables, { next, onState })` (`src/lib/graphql/subscribe-live.ts`). Get the client with `getGraphQLWsClient(person)` (`src/lib/graphql/ws-client.ts`), where `person` is `usePageSubject()` on a page: a connection belongs to one person, and another person's token counts as none. `subscribeLive` subscribes again after an error and reports one state, which the page shows with `NotLive` (`src/components/playground/not-live.tsx`). Its waits and limits are in `live-timing.ts`. Read again what the page shows after every new start, because events in between are lost. Any part of an event may be null. Where the schema gives null a meaning, such as no score yet, show that; otherwise the part failed to load, so keep the one you have. Chat and notifications do not use it yet.

- Error format follows Spring GraphQL convention (`extensions.classification`)
- **`schema.graphqls`** is a copy of the backend's schema, never edited by hand; its first line names the source commit. `schema:sync` and `schema:check` fetch first and read a git revision, never the backend's working tree. `schema:check` works in a temporary copy of the app, so it never touches your generated files. The backend folder is `BACKEND_PATH` (default `../playground-backend`). Pass a ref such as `-- origin/some-branch` when both repositories change together
- **The old way is being removed**: `src/lib/graphql-request.ts` (`query`, `authQuery`, `authMutate`), `src/lib/graphql-fragments.ts` and `json-to-graphql-query`. ESLint refuses them outside the list in `eslint.config.mjs`; take a file off that list when you convert it, and never add one

**i18n** (`src/i18n/`): Type-safe translation with dot-notation paths (e.g., `t("nav.footer.about")`). Uses the `next-intl` library. The compiler checks message keys and the values passed to them, using `messages/en.d.json.ts`: a git-ignored file that `next dev`, `next build` and `npx next typegen` write from `messages/en.json`. After editing messages without a dev server running, run `npx next typegen` before `npx tsc --noEmit`.

**Routing**: next-intl wraps around these NextJS components for routing. Use these instead of the built-in NextJS ones: `Link, redirect, usePathname, useRouter, getPathname` should all be imported from `"@/i18n/navigation"`

**Forms**: We use TanStack Form as the form control in this project. Forms should be validated with Zod v4 (not v3 — e.g., `z.number()` does not accept `invalid_type_error`; use `{ error: "..." }` or `{ message: "..." }` instead).

**TanStack docs lookup**: use the TanStack CLI with `--json`:

```bash
npx @tanstack/cli search-docs "<query>" [--library <id>] [--framework <name>] --json
npx @tanstack/cli doc <library> <path> --json   # e.g. doc query framework/react/overview
npx @tanstack/cli libraries [--group state|headlessUI|performance|tooling] --json
```

**Styling**: Tailwind CSS v4 with CSS variables. Use `cn()` utility from `@/lib/utils` to merge class names. Use the Typography from `src/components/ui/typography`. All text should be wrapped in a `src/components/ui/typography.tsx` component

### TypeScript Type Conventions

**Response types** (data from the server): fields are always present but may be null. Use `field: T | null` for nullable schema fields, never `field?: T | null`.

**Input types**: use `field?: T` for optional fields that can be omitted.

**Update/patch inputs**: the GraphQL backend uses PATCH semantics for all update mutations unless otherwise specified. This means three states are possible for nullable fields:

- `undefined` (omit the field) — leave unchanged
- `null` — clear the value in the database
- A value — update to that value

Model these as `field?: T | null`. For non-nullable schema fields on update inputs (e.g., `firstName` on a user), null is not allowed — use `field?: T`.

**No barrel files**: import directly from source files, not from `index.ts` re-exports.

### Path Aliases

`@/*` maps to `./src/*` (e.g., `import { Button } from "@/components/ui/button"`)

## Environment Variables

Required variables (see `env.example`):

- `BETTER_AUTH_SECRET` / `BETTER_AUTH_URL` - Auth configuration
- `KEYCLOAK_CLIENT_ID` / `KEYCLOAK_URL` / `KEYCLOAK_REALM` - OAuth provider
- `API_SERVER_URL` - GraphQL backend endpoint for server-side requests
- `NEXT_PUBLIC_API_SERVER_URL` - The same backend as seen from the browser, used for WebSocket subscriptions

## Adding shadcn/ui Components

```bash
npx shadcn@latest add <component-name>
```

Components are configured with RSC support, the `base-vega` style (see `components.json`), and Lucide icons. Components are built on top of BaseUI

# Behavioral

## 1. Think Before Coding

Before implementing:

- State the assumptions you made, and say so when a simpler approach exists.
- Ask when different readings would lead to materially different work and the code can't settle it. Otherwise take the conventional option, mention it, and keep going.

## 2. Simplicity First

**Minimum code that solves the problem. Nothing speculative.**

- No features beyond what was asked.
- No abstractions for single-use code.
- No "flexibility" or "configurability" that wasn't requested.
- No error handling for impossible scenarios.
- If you write 200 lines and it could be 50, rewrite it.

Ask yourself: "Would a senior engineer say this is overcomplicated?" If yes, simplify.

## 3. Surgical Changes

**Touch only what you must. Clean up only your own mess.**

When editing existing code:

- Don't "improve" adjacent code, comments, or formatting.
- Don't refactor things that aren't broken.
- Match existing style, even if you'd do it differently.
- If you notice unrelated dead code, mention it - don't delete it.

When your changes create orphans:

- Remove imports/variables/functions that YOUR changes made unused.
- Don't remove pre-existing dead code unless asked.

The test: Every changed line should trace directly to the user's request.

## 4. Tests First

For a bug, write a test that reproduces it before fixing it. For a refactor, run the affected tests before and after.
