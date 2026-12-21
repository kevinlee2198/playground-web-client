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
npx playwright test --project=chromium                             # Run all Playwright integration tests (chromium only)
npx playwright test --project=chromium tests/pages/about.spec.ts   # Run a single spec file
```

**Important**: Always capture test output to a file (e.g., `2>&1 | tee /tmp/pw-results.txt`), then read the file for analysis. Never re-run tests just to grep for a different part of the output — tests are expensive.

**`--project=chromium` is a deliberate subset, not the whole suite.** CI runs bare
`npx playwright test`, which is **546 tests across chromium + firefox + webkit** — the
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
- **Default answers**: `tests/fixtures/graphql-handlers.ts` routes GraphQL operations by field name to mock responses and lets every other request through. `tests/fixtures/test-fixtures.ts` registers it for every test automatically
- **`answerGraphQL()`** (`tests/fixtures/graphql-mock.ts`): the only place that reads a GraphQL request. It turns a resolver `({ field, query, variables, headers }) => body | Response | undefined` into a `next.onFetch` handler; a resolver that throws answers with a 500. Never parse `request.json()` or match the `/graphql` URL in a spec
- **Per-test overrides**: `next.onFetch(answerGraphQL(...))` in the test or a `beforeEach`. Handlers are tried newest first; one that returns `undefined` lets the earlier ones (and finally the defaults) answer
- **`withMeGuard()` / `withMeGuardMap()`**: build an override that still answers the `me` query, e.g. `next.onFetch(withMeGuard(() => response))`
- **`"continue"`**: a handler may return `"continue"` to let the real request through (the defaults do this for everything that is not GraphQL). It fails for a server-side request with a body, such as a POST: Next's test mode has already read the body and cannot send it again. Forward such a request with `fetch(request)` from the handler instead (see `tests/navigation/auth.spec.ts`)

**How testProxy works**: When a test runs, the Playwright fixture injects `Next-Test-Proxy-Port` headers into browser requests. Next.js sees these headers and routes its server-side fetches through a proxy where the test's `next.onFetch` handlers answer them. The same handlers also answer the browser's cross-origin `fetch()` calls (for example a client-side GraphQL request); navigations, same-origin requests and other resource types go straight through.

**Critical limitation**: The proxy only intercepts fetches for requests with the test header. Playwright's `webServer.url` health check does NOT go through the proxy. If the health check URL hits a page that makes server-side fetches to an unavailable backend, it returns 500 and Playwright times out (it requires 2xx/3xx/400-403). The `webServer.url` must point to an endpoint that responds without a backend (e.g., `/api/health`).

### Debugging with the Playwright MCP plugin

The `playwright` plugin (`@playwright/mcp`) exposes browser automation as MCP tools for interactively controlling a browser to debug test failures or inspect page state. Call the tools directly — no shell commands needed.

| Tool | Purpose |
| --- | --- |
| `browser_navigate` | Open a URL (e.g. `http://localhost:3000/en`) |
| `browser_snapshot` | Accessibility tree with element refs |
| `browser_click` | Click an element by ref from the snapshot |
| `browser_type` | Type/fill text into an element |
| `browser_console_messages` | View console errors |
| `browser_network_requests` | Inspect network requests |
| `browser_evaluate` | Run JS in the page context |
| `browser_take_screenshot` | Capture a screenshot |
| `browser_close` | Close the browser |

This is invaluable for debugging why a test assertion fails — take a snapshot to see the actual DOM/accessibility tree, check console for errors, inspect network requests, etc. Much faster than re-running tests with different assertions.

## Spec-Driven Development

For multi-step features, use Plan Mode to create specifications before implementation:

1. Start with `claude --permission-mode plan` or press `Shift+Tab` to enter plan mode
2. Ask Claude to interview you about requirements (e.g., "Interview me about this feature before starting")
3. Review and approve the implementation plan
4. Claude executes the approved plan

For complex features, use `claude --model opusplan` for stronger reasoning during planning.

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

Implementation subagents should load these skills before starting work. Review subagents should use them as part of their review criteria.

**Specifications directory:** `.claudedoc/<feature-name>/`

- `requirements.md` - Functional requirements from requirements agent
- `design.md` - Technical design from design agent
- `qa-report.md` - Verification report from QA agent

**Usage:**

```
# Start with requirements gathering
/requirements

# Review requirements against web interface guidelines
/web-design-guidelines

# Then design
/design

# Implement
/implementation

# Verify
/qa

# Code review uses plugin agents (pr-review-toolkit)
```

## Architecture

This is a Next.js 16 application using the App Router with TypeScript strict mode.

### Directory Structure

- `src/app/[locale]/` - Dynamic language routing (i18n). All pages are nested under a `[locale]` segment.
- `src/components/ui/` - shadcn/ui components (default style with Lucide icons)
- `src/components/playground/` - App-specific components (navbar, footer)
- `src/components/auth/` - Authentication UI components
- `src/lib/` - Utilities, auth config, GraphQL client, i18n helpers
- `messages/{locale}.json` - i18n JSON dictionary files (currently English only)

**File Conventions**
Always use these file names in the `app/` directory:

- `page.tsx` - Route page component
- `layout.tsx` - Shared layout wrapper
- `loading.tsx` - Loading UI (Suspense fallback)
- `error.tsx` - Error boundary (must be Client Component)
- `not-found.tsx` - 404 page
- `route.ts` - API route handler
- `template.tsx` - Re-rendered layout
- `default.tsx` - Parallel route fallback

### Key Patterns

**Server vs Client Components**:

- Default to Server Components - Only use Client Components when you need interactivity
- Client components are marked with `"use client"` and used for interactive elements (auth buttons, forms).
- Zero client-side JavaScript for static content
- Async components are supported and encouraged

**Authentication**: Better Auth with Keycloak OAuth (PKCE flow, stateless/database-less). Session stored in JWE cookies. Keycloak access tokens (JWTs) and refresh tokens are stored in an encrypted `account_data` cookie — there is no database.

- Server-side: `auth.api.getSession({ headers: await headers() })`
- Client-side: `useSession()` hook from `@/lib/auth-client`
- Access token: `getKeycloakTokens(headers)` from `@/lib/auth` (wraps `auth.api.getAccessToken` with `useAccountCookie: true`) — returns `{ accessToken, accessTokenExpiresAt, scopes, idToken }`
- **Session and token refresh**: an hour without activity signs a person out. On every page request, soft navigations included, `src/proxy.ts` renews the session cookies, refreshes an expired access token and hands the new cookies to that request's render; `getKeycloakTokens()` refreshes where the proxy did not (server actions). Token calls to Keycloak time out after 5 seconds with `KEYCLOAK_TIMEOUT` (the sign-in code exchange has no timeout).
- Sign-in: `signInWithKeycloak()` from `@/lib/auth-client`; Keycloak redirects back to `/api/auth/callback/keycloak`.

**GraphQL Client** (`src/lib/graphql-request.ts`):

- `query(q)` / `mutate(m)` - Unauthenticated requests
- `authQuery(q)` / `authMutate(m)` - Automatically injects Bearer token from session
- If authenticated - use the auth versions
- Uses `json-to-graphql-query` to build queries from objects. Do not use plain strings
- Error format follows Spring GraphQL convention (`extensions.classification`)
- Queries are sent to a spring-boot graphql server

**i18n** (`src/i18n/`): Type-safe translation with dot-notation paths (e.g., `t("footer.company.about")`). Uses the `next-intl` library.

**Routing**: next-intl wraps around these NextJS components for routing. Use these instead of the built-in NextJS ones: `Link, redirect, usePathname, useRouter, getPathname` should all be imported from `"@/i18n/navigation"`

**Forms**: We use TanStack Form as the form control in this project. Forms should be validated with Zod v4 (not v3 — e.g., `z.number()` does not accept `invalid_type_error`; use `{ error: "..." }` or `{ message: "..." }` instead).

**TanStack docs lookup**: The `@tanstack/cli` MCP server was removed upstream (see their [MCP migration](https://tanstack.com/cli/latest/docs/mcp-migration)). Look up TanStack docs via direct CLI commands with `--json` instead:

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
- `NEXT_PUBLIC_API_SERVER_URL` - GraphQL backend endpoint (also used for WebSocket subscriptions)

## Adding shadcn/ui Components

```bash
npx shadcn@latest add <component-name>
```

Components are configured with RSC support, default style, and Lucide icons. Components are built on top of BaseUI

# Behavioral

Behavioral guidelines to reduce common LLM coding mistakes. Merge with project-specific instructions as needed.

**Tradeoff:** These guidelines bias toward caution over speed. For trivial tasks, use judgment.

## 1. Think Before Coding

**Don't assume. Don't hide confusion. Surface tradeoffs.**

Before implementing:

- State your assumptions explicitly. If uncertain, ask.
- If multiple interpretations exist, present them - don't pick silently.
- If a simpler approach exists, say so. Push back when warranted.
- If something is unclear, stop. Name what's confusing. Ask.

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

## 4. Goal-Driven Execution

**Define success criteria. Loop until verified.**

Transform tasks into verifiable goals:

- "Add validation" → "Write tests for invalid inputs, then make them pass"
- "Fix the bug" → "Write a test that reproduces it, then make it pass"
- "Refactor X" → "Ensure tests pass before and after"

For multi-step tasks, state a brief plan:

```
1. [Step] → verify: [check]
2. [Step] → verify: [check]
3. [Step] → verify: [check]
```

Strong success criteria let you loop independently. Weak criteria ("make it work") require constant clarification.

---

**These guidelines are working if:** fewer unnecessary changes in diffs, fewer rewrites due to overcomplication, and clarifying questions come before implementation rather than after mistakes.
