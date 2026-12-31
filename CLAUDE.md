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

Capture test output to a file (`2>&1 | tee /tmp/pw-results.txt`) and read the file. Never re-run tests only to look at another part of the output.

`dev`, `build`, `test`, `lint` and `typecheck` run `generate` themselves. A direct `npx vitest`, `npx tsc` or `npx playwright` uses the files of the last generation, so a fresh checkout needs `npm run generate` first.

**A chromium run is not the full suite.** CI runs the same tests in chromium, firefox and webkit, which Next's own config adds, in one job per engine and shard; the check "Integration Tests" passes only when all of them passed. Use `--project=chromium` while developing. GitHub runs all three on every pull request; land only when they pass.

### Tests

- **Unit tests** (Vitest): `__tests__/**/*.test.ts(x)`, in jsdom
- **Browser specs** (Playwright): `tests/**/*.spec.ts`, the real app without a real backend

Read the `client-tests` skill before you write, change, review or debug either.

## Spec-Driven Development

For multi-step features, write a design and have it reviewed before implementing. A bigger feature starts with a requirements file; a smaller one starts at step 3. The agents are in `.claude/agents/`; what they write goes to `.claudedoc/<feature-name>/`.

1. **requirements** interviews you about the feature and writes `requirements.md`
2. **/web-design-guidelines** checks the requirements; fix what it finds before the design
3. **design** writes `design.md`
4. **adversarial-reviewer** looks for flaws, race conditions and edge cases; fix the design before implementing
5. **implementation** builds it
6. **qa** checks it against the requirements, runs build and lint, and writes `qa-report.md`
7. **debugger** finds the cause when something fails

**Review.** In multi-task work, each task is reviewed (`pr-review-toolkit:code-reviewer`) and its findings fixed before the next task starts and before anything is merged. A branch may be pushed and opened as a draft pull request as soon as it is built, so that the full suite runs while the review does. A task that changes more than about 150 lines outside tests is simplified first (`pr-review-toolkit:code-simplifier`); a deletion, a change to tests only or a small fix is not. A branch of several tasks gets a simplifier and a review of the whole branch before it is merged. A review of UI work runs the touched pages in chromium, firefox and webkit.

For comments, see the `no-comments` skill (`/no-comments`); what may stay is listed in `.claude/agents/comment-sicko.md`.

**Required skills for implementation and review:**

- **/vercel-react-best-practices** before writing or reviewing React/Next.js code
- **/web-design-guidelines** when writing or reviewing UI components
- **/client-tests** when writing, changing or reviewing a test
- **/frontend-design:frontend-design** (a plugin, enabled in `.claude/settings.json`) when designing a new screen or component, or reshaping how an existing one looks. Apply it inside this app's design system (shadcn `base-vega`, the Typography components, the Tailwind theme variables); it does not license a new look per feature

The `implementation` and `qa` agents have no Skill tool: give them the paths of the `SKILL.md` files in the brief. `frontend-design` is not a file in this repo, so the session that dispatches the work invokes it and writes the direction into the design document or the brief.

## Existing tools first

When a maintained, widely used tool or library already does what you are about to build, use it: it has met cases ours has not. Building our own needs a reason strong enough to put in front of the owner first, such as that nothing existing does the job, or that what exists cannot be run safely.

## App-wide rules

These hold on every screen. New and changed code follows them; existing code is being brought in line. A feature that has to break one says so in its design, with the reason.

- **The person's next step.** Add a separate outcome, message, state or setting only where the person's next step differs and the app cannot take that step for them. Otherwise use the general one.
- **Explicit or general.** A type should be as specific as the things it describes really are, and no more. Where the product gives a thing a meaning of its own, and people look for it, count it or compare it by that meaning, as with a sport's statistics or a kind of score, give it a type of its own: then the schema and the compiler say when it is wrong. Where many things are one idea whatever they are about, as with what a person may do (one shape, `can(action)` on the thing itself, with one list of actions for each kind of thing), or the one refusal for not allowed, gone, full and archived, one general shape is the better design, and a type for each case would only be copies to keep in step. To choose, ask what the reader does next, whether a person or the code: keep cases apart where that differs, make them one where it does not. If you cannot tell, take the simpler shape; one type is easier to split when a reader needs the difference than copies are to merge. In both directions, never make a reader guess or parse: no codes, strings to split or field/value pairs where a type could say it.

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
- **Live events** carry the current state. Replace the whole thing the event is about, and never combine old and new parts. Ignore an event with a lower `revision` than the one shown. Of the same statistics row, keep the higher `version`. In a list, replace the entry with the same id or add it.
- **Loading** a page or list ends in its content, "nothing here" (`Empty`), "couldn't load" with Retry (`LoadError`, `PageLoadError`), "sign in" (`SignInState`) or not found. Something hidden from the person looks the same as something that does not exist.
- **Reading in the browser.** If the page can read it on the server, do that. After the page has loaded, a component reads with a GET route handler, never with a server action, and shows loading with plain state, never by awaiting in a transition: either would hold back what a person presses. Server actions are for changes. Three exceptions: the link preview (`resolveUrl`) checks something the person entered, so it is sent like a change; the live connection's token comes from a POST route, because the answer is a credential; the place search is a POST read (`readFrom(path, "POST")` and `export const POST = readRoute(…)`), because what a person types may be their home, and an address line is kept in logs on the way.
- **Lists.** Never count or filter only the entries loaded so far; ask the server.
- **Permissions.** Show a button only if the server says the person may use it. Never work that out from a role. Ask the thing itself, as `canStart: can(action: START)`; a team answers `JOIN` for itself.
- **Scores.** A score nobody entered is shown as missing, never as 0–0. A tie is a result.
- **Nothing without a reader.** Request only fields the app reads, and offer a setting only if it changes something. Remove what your change leaves unread.
- **Texts and dates.** General texts live under `common` in the messages file; a special one needs a reason. Show a game's time with `<GameTime>`, or with `formatGameDate` where only text fits: it is the time at the place, the same for everybody, and `GameTime` adds the reader's own while the game is planned. Print every other date with `useFormatForViewer`, in the reader's own time. The server does not know that time, so the hook gives an empty text there: keep the date's room free, and draw a sentence around it only in the browser. ESLint refuses other ways to print a date.
- **Tests.** Test a behaviour once, at the lowest level that can see it. Who may see or do something may be tested again in the browser.

## Architecture

This is a Next.js 16 application using the App Router with TypeScript strict mode.

- `src/app/` - only files whose names mean something to Next, such as `page.tsx` and `route.ts`; pages are nested under the language
- `src/features/<name>/` - everything of one feature: components, actions, operations, hooks, and in `reads/` what the browser reads
- `src/components/` (`ui/`: shadcn/ui; `playground/`: what screens share, such as `page-for` and `load-error`), `src/hooks/` and `src/lib/` - what no feature owns. Shared code imports no feature, so that a feature can change without the rest; ESLint refuses it
- `messages/{locale}.json` - the texts (currently English only)
- `@/*` maps to `./src/*`. No barrel files: import from the source file, not from an `index.ts`

### Key Patterns

**Components**: Server Components by default; Client Components only where there is interactivity.

**Authentication**: Better Auth with Keycloak and no database; the session and Keycloak's tokens live in encrypted cookies. Before changing how it works inside, read the `changing-sign-in` skill. The rules:

- **Pages**: every page with anything personal returns `pageFor("person" | "anyone", render)` (`src/components/playground/page-for.tsx`), which hands `render` the viewer, `{ subject, session, name }`, or null for `anyone`. Without a person, `"person"` shows the sign-in state at the same address. `pageFor` first reads the state of the person's account. Without an active one it shows that state's page in place of the content and does not run `render`. A `loading.tsx` above a page for a person returns `loadingForPerson(skeleton)`, and `generateMetadata` uses `asViewer`. A layout never decides by the person: a link below it does not render it again
- **Other server code**: the GraphQL helpers handle the token themselves. Where there is no GraphQL request, `currentSession()` from `@/lib/graphql/access-token` says who is signed in. If you do need `readToken()`, call the token's `keep()` only once the server has accepted the token
- **Client**: `useSession()` from `@/lib/auth-client` is who is signed in now; `usePageSubject()` (`src/components/auth/page-person.tsx`) is the person the page was rendered for. When another person is here, or the page's person has pressed Sign Out, the tab loads anew by itself; never react to that in a component
- **Secrets**: never log, throw or return a whole `Exchange` or `TokenResult`: one holds the session's key, the other the token
- **Sign-in and sign-out**: `signInWithKeycloak()` from `@/lib/auth-client`, `signOutEverywhere()` from `@/lib/sign-out`. No server action signs anyone out

**GraphQL** (`src/lib/graphql/`): operations are `.graphql` files. GraphQL Code Generator (`codegen.ts`) turns each `x.graphql` into a git-ignored `x.generated.ts` beside it, with the types and one plain string per operation.

To add an operation:

1. Write it in a `.graphql` file in the feature's folder, beside its only caller if that is a component or an action; for a read in the browser, in the feature's `reads/`. Give it a unique PascalCase name and a variable for every value that can vary. Put a fragment beside the component that renders it; `src/graphql/` is only for fragments without a single owner (`UserRef`). Select `__typename` on every union and interface.
2. Run `npm run generate` (`npm run dev` watches). A misspelt field stops it with the file and line. Import documents and types straight from `./x.generated`, enums from `@/graphql/enums.generated`.
3. A page reads with `readFor("person" | "anyone", SomeDocument, variables, pick)` (`src/lib/graphql/read-for.ts`). It never throws and says `loaded`, `signIn`, `notFound` or `failed`; for `"person"` nothing is sent without a session. `pick` returns the field that was asked for; a null one is `notFound`, or `failed` when the server gave any error but `NOT_FOUND`, `FORBIDDEN` and `BAD_REQUEST`.
4. Mutations: a server action takes the page's `owner` and returns `change(owner, SomeDocument, variables)` (`src/lib/graphql/change.ts`). Select the union's `…Response` and, as the action needs, `RefusedError`, `InputError` and `RateLimitedError`; on each error `reference` and never `message`. It does not compile otherwise. `change` reads the page again after a `RefusedError`; call `refresh()` yourself when it worked and the screen must show the change. Leave it out when the action is also used in a list that has loaded more pages, because a new first page starts that list again; the screen that needs it calls `router.refresh()`. A component calls an action that a person asked for only through `useChange()` (`src/hooks/use-change.ts`), as `send((owner) => someAction(owner, id))`, which shows the shared sentences of `common.outcomes`. Marking something as read is not asked for, so it says nothing when it fails: it goes through the hook the bell and the chat share, one request at a time. Add an `input` handler exactly when the union has an `InputError`, `readAgain` when the component loads data of its own, which `refresh()` does not reach, and `worked` only when the screen has something to do, such as closing a dialog. `endGame` is the example. An action that may take long, such as sending a file or a chat message, calls `outcomeOf` from the same file instead: `useChange` waits in a transition, which would hold back what a person presses meanwhile. Send every file with `uploadFile` (`src/lib/upload/upload-file.ts`). Its last step is what confirms the file: `confirmUpload`, or for a chat photo sending the message. When that step fails, `uploadFile` sends it once more without the file, so it must be safe to send twice. A file that failed shows `uploadFailureMessage`.
5. Reads in the browser: the operation and the component's function (`readFrom<typeof GET>(path)`, `src/lib/read-from.ts`), which never throws, in the feature's `reads/`, and `src/app/api/read/<name>/route.ts` (`export const GET = readRoute(…)` around `readFor`). Ignore an answer that no longer belongs to what is on the screen. Only `CurrentUserProvider` (`src/components/auth/current-user.tsx`) reacts to `signIn` by checking who is here.
6. Subscriptions: `subscribeLive(client, SomeDocument, variables, { next, onState })` (`src/lib/graphql/subscribe-live.ts`), with the client from `getGraphQLWsClient(person)` (`src/lib/graphql/ws-client.ts`), where `person` is `usePageSubject()`. It subscribes again after an error that can pass, and reports one state, which the page shows with `NotLive` (`src/components/playground/not-live.tsx`); when that is stopped with `refused` and the subscription is about one thing that can be hidden from the person, as a game is, read the page again. It is live from the first event of each subscription. When that event brings everything the page shows, as a game's does, replace what you hold and read nothing; otherwise read again after every new start, because events in between are lost. An event with errors is never passed on, so null always has the meaning the schema gives it. What the layout shows on every page stands outside the page's person and has no room for `NotLive`: there `person` is the session's `subject`, and `stayLive` (`src/lib/graphql/stay-live.ts`) subscribes and starts again a minute after live updates have stopped.

- **Lists that load more**: when the first page comes from the server and the list changes only by loading more or by a new first page, use `useNextPages` (`src/hooks/use-next-pages.ts`). A list that loads more when its end comes into view ends with `EndOfList` (`src/components/playground/end-of-list.tsx`), which also shows loading and failure. When the first page is read in the browser, read it in one component and give it to an inner one that uses `useNextPages`. A list that live events also change uses `useMoreOfLiveList` (`src/hooks/use-more-of-live-list.ts`). Both also work in a scroll box; a list that must have an observer of its own needs `scrollMargin` there. A "Load More" button is `LoadMore` (`src/components/playground/load-more.tsx`): it stays focusable while it loads, shows its failure, and keeps the keyboard's place when the last page arrives
- **`schema.graphqls`** is a copy of the backend's schema, never edited by hand. `schema:sync` and `schema:check` read a git revision of the backend (`BACKEND_PATH`, default `../playground-backend`), never its working tree. Pass a ref such as `-- origin/some-branch` when both repositories change together

**i18n** (`src/i18n/`): `next-intl`, with dot-notation keys (`t("nav.footer.about")`). The compiler checks the keys and their values with a git-ignored file that `next dev`, `next build` and `npx next typegen` write from `messages/en.json`. After editing messages without a dev server, use `npm run typecheck`, or run `npx next typegen` before `npx tsc --noEmit`.

**Routing**: navigate with `@/i18n/navigation`, which keeps the person's language; ESLint refuses the originals.

**Forms**: TanStack Form, validated with Zod v4 (not v3: `{ error: "..." }`, not `invalid_type_error`). Look up TanStack's docs with `npx @tanstack/cli search-docs "<query>" --json` and `npx @tanstack/cli doc <library> <path> --json`.

**Styling**: Tailwind CSS v4 with CSS variables. Merge class names with `cn()` from `@/lib/utils`. Wrap all text in a component from `src/components/ui/typography.tsx`.

**shadcn/ui**: `npx shadcn@latest add <component-name>`. The components are built on Base UI, not Radix.

**Update inputs are patches**, unless the schema says otherwise: omit a field to leave it unchanged, send `null` to clear it, send a value to set it. Some fields refuse `null`; the schema's description says which, the type does not.

**Environment variables**: see `env.example`.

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

- Don't "improve" or refactor adjacent code, comments, or formatting that isn't broken.
- Match existing style, even if you'd do it differently.
- Remove imports/variables/functions that YOUR changes made unused. Mention older dead code - don't delete it.

The test: Every changed line should trace directly to the user's request.

## 4. Tests First

For a bug, write a test that reproduces it before fixing it. For a refactor, run the affected tests before and after.
