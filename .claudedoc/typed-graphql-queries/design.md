# Typed GraphQL operations with variables: design

Status: final design, 2026-12-21, revised after an adversarial review. Based on client `82fb927` and the backend's `main` at `ed659f9c`. The rulings in section 14 were made while the owner was away and may be revisited.

How to read the claims: **[ran]** means a command was run in the spike. **[read]** means code or documentation was read. **[judgement]** means an opinion.

## 1. Summary

- Write every operation in a `.graphql` file beside the code that uses it.
- Generate one TypeScript file per `.graphql` file with **GraphQL Code Generator**: its `typescript-operations` plugin, its `near-operation-file` preset, and one small local plugin that writes each document as a plain string.
- Send values as variables. The query text is fixed when the app is built, and the values travel beside it.
- Take all response, input and enum types from the schema. Delete the hand-written copies.
- From the first typed operation on, a test fails when a request has no answer (section 8.1).
- The last piece waits for the stat-entry grid's read-only step (C2), which deletes the stat saving code (sections 11 and 12).
- Do not use the client preset. It puts every operation of the app into the browser (section 3).
- Nothing changes for people using the app, except that bugs found on the way get fixed (section 2).

### Size of the job

| | Count |
|---|---|
| `query` / `mutate` / `authQuery` / `authMutate` calls | 108 (a text search says 109, but one hit is `navigator.permissions.query`) |
| Calls through a `queryFn` variable (`loadMoreGames`, `loadGameMedia`) | 2 |
| Subscriptions | 3 |
| `new EnumType(...)` that disappear | 35 |
| Unit test files that use `graphql-request` | 14 |

## 2. Problems found while designing

Items 1 to 3 are bugs people would meet.

1. **Ids are strings, but the app says they are numbers. This breaks starting a chat and the follow lists.** The schema types every id as `ID`. graphql-java 26.1, the version the backend uses, sends a numeric id as the string `"5"` **[ran]**. The backend registers no `ID` scalar of its own **[read]**. The app declares ids as `number` in 89 files, and three server actions check them with `z.number()`, which rejects a string:
   - `createDirectMessage` (the Message button, and a new direct chat),
   - `createGroupChat`,
   - `loadFollowers` / `loadFollowing` (the follow lists always show an error).

   Sending a message in an existing chat is fine; it already checks for text. No code on the broken paths converts the id **[read]**. Tests pass because the mock data uses number ids. This was not clicked through against a real backend. **Fixed in piece 1.**
2. **Being removed from a chat room crashes the page.** The backend sends the removed person an event whose `chatRoom` is null. The client starts with `event.chatRoom.id` (`chat-layout.tsx:122`, `conversation-view.tsx:192`), so it throws and the room stays in the list **[read]**. The field `chatRoomId` was added to the schema for this case. **Fixed in the catch-up piece.**
3. **`updateUser` hides a rejection.** Its union can return `InvalidInputError`, but the action selects no error and does not check `__typename`. A rejected name or biography is reported as saved **[read]**. **Fixed in the catch-up piece.**
4. **The schema copy is behind the backend's `main`.** 15 fields became nullable, 7 `chatRoomId` fields were added, and `EndLivestreamResult` gained `InvalidInputError` **[ran]**. Nothing reported this. **Fixed in the catch-up piece; kept fixed by section 7.2.**
5. **`npm run schema:sync` copies whatever branch the backend folder has checked out.** It reads the working tree **[read]**. **Fixed in piece 2.**
6. **Values reach the query text unescaped.** `new EnumType(sort.field)` writes text from the browser straight into the query (`game/actions.ts:526`; `filters.sportType` and `gameStatus` as well) **[read]**. A caller can only act with their own rights, so the risk is low. Variables remove it.
7. **The six game list selections differ** by accident as well as on purpose. A unit test counts how often a fragment is spread, to keep them together **[read]**. **Fixed in piece 5.**

## 3. The tool

### 3.1 Comparison

All tools were installed with graphql 17.1.0, TypeScript 6.0 and Next 16.5.3 on Node 26, using the full 10,717-line schema.

| | Codegen, file beside operation (**recommended**) | Codegen client preset 7.0.1 | gql.tada 1.11.7 | Objects + typed variables |
|---|---|---|---|---|
| Accepts graphql 17 and TypeScript 6 | Yes **[ran]** | Yes **[ran]** | Yes **[ran]** | n/a |
| Misspelt field in the operation | Generation fails, with file and line **[ran]** | Same validation **[judgement]** | Plain `tsc` does **not** report the line; `gql.tada check` does **[ran]** | Not caught without building our own type layer |
| Misspelt field in code, wrong variable type | `tsc` fails **[ran]** | `tsc` fails **[judgement]** | `tsc` fails **[ran]** | Variables only |
| Browser cost of one small subscription | 0.7 KB **[ran]** | **27.8 KB: every operation in the app** **[ran]** | 27.2 KB (parser and printer) **[ran]** | The query builder |
| Time for about 80 to 105 operations | 2.1 s generate + 1.8 s `tsc` **[ran]** | 4.1 s for 5 operations **[ran]** | 3.8 s `tsc` + 3.2 s check **[ran]** | none |
| Generation step | Yes | Yes | Schema only | No |
| Development packages added | About 220 for the whole set tried | Same family | A few | None |

The timing row used an isolated project with only the operations in it.

### 3.2 Recommendation

**Codegen with a file beside each operation.** The reasons, strongest first:

1. **A wrong operation stops the build,** with the file and line.
2. **Operations are real `.graphql` files.** They can be linted, checked against another version of the schema, and handed to the backend as the list of allowed operations.
3. **The browser gets a plain string** and no GraphQL code. Only three subscriptions run there, so this saves about 27 KB once, not per page.

**Why not the client preset.** Its `graphql()` function looks a document up in a map of all documents, so a client component that needs one subscription ships them all. The cure is a compiler plugin whose last release was July 2025 (0.2.0) **[read]**. That is a poor match for a Next version that moves its compiler often. It also writes an `index.ts` barrel by default.

**Why not gql.tada.** It is the closest rival, and pleasant to use because types update while you type. It loses because `tsc` alone does not report a bad document, its operations live inside TypeScript files, a parser ships to the browser, and each fragment must be passed by hand to each document.

**Why not objects with typed variables.** We would have to build and maintain the type layer ourselves.

**What would change the answer:** Codegen no longer supporting a graphql or TypeScript version we need. The `.graphql` files would still be usable, so the cost of leaving is low.

### 3.3 Traps the spike found

- **Do not name generated files `x.graphql.ts`.** `import "./x.graphql"` satisfies `tsc`, but Turbopack opens the raw `.graphql` file and the build fails with "Unknown module type" **[ran]**. Use `x.generated.ts`.
- **The default configuration generates only the enums that some operation uses.** With only the settings operations present, 4 of the schema's 62 enums came out **[ran]**. An enum the UI needs would then vanish when the last operation using it changes. Section 5 has the fix.
- **The standard `typed-document-node` string mode repeats a `TypedDocumentString` class in every file.** Its documents are `String` objects, not strings. The local plugin avoids both.

## 4. Writing an operation

### 4.1 Layout

```
codegen.ts
codegen/typed-documents.mts          local plugin, about 50 lines
schema.graphqls                      copy of the backend schema (committed)
src/graphql/
  user.graphql  errors.graphql  game.graphql  chat.graphql  resource.graphql
  enums.generated.ts                 every enum in the schema
  inputs.generated.ts                input types that operations use
src/components/game/game-card.graphql        fragment GameCard
src/app/[locale]/game/[id]/game-page.graphql query GamePage
src/hooks/game-events.graphql                subscription GameEvents
src/lib/graphql/
  typed-document.ts  request.ts  auth-headers.ts  result.ts  subscribe.ts  ws-client.ts
```

Every `x.graphql` produces an `x.generated.ts` beside it. Import straight from that file; there are no barrel files.

### 4.2 Rules

- **An operation lives beside its only caller.** Several operations of one feature may share a file.
- **A fragment lives beside the component that renders it.** Example: `GameCard` beside `game-card.tsx`. Every list spreads `...GameCard`, which replaces the six separate selections.
- **`src/graphql/` holds only fragments with no single owner:** `UserRef`, `GameUser`, `ErrorFields`, sport metadata, resources, chat messages. This replaces `graphql-fragments.ts`.
- **Do not name a document `enums.graphql` or `inputs.graphql`;** its output would collide with the shared files.
- **Names:** operations are verbs or places (`GamePage`, `UpdateUserPreferences`, `GameEvents`). Names are unique across the app, and generation fails if they are not.
- **Fixed values stay in the text** (`first: 50`). Anything that can vary is a variable.
- **No operation is built at run time.** `loadMoreGames` leaves out viewer fields for signed-out people today. The schema returns null, or an empty wrapper, for those fields, so one document serves both. `GameEdge.distance` is null without a location, so it is always selected too.
- **Selecting a member of a union or interface always includes `__typename`.**

### 4.3 How a component gets its types

```ts
import type { GameCardFragment } from "./game-card.generated";
export function GameCard({ game }: { game: GameCardFragment }) { … }
```

**No fragment masking.** Masking hides a fragment's fields from the parent. This app merges live events and page data into one local state, so parents do need those fields. Review covers what masking would add; a lint rule may follow later (section 9).

## 5. Types

| Schema | TypeScript | Reason |
|---|---|---|
| `ID` | `string`, in and out | That is what the server sends. No `string \| number`, or the mistake in section 2 comes back. |
| `DateTime`, `Date` | `string` | ISO text. Parse where it is shown. |
| `Long` | `number` | The backend's own scalar was run: `3` and `9007199254740991` arrive as JSON numbers, and only a larger value arrives as text **[ran]**. The class is the same on the backend's `main`. The fields are file sizes, `expectedVersion`, and the grid's `version` and `revision`; none can get that large. |
| `JSON` | `unknown` | The reader must check it. |

`strictScalars` is on, so a new scalar stops generation until someone chooses its type.

**Enums.** All 62 enums of the schema are generated into `src/graphql/enums.generated.ts`, whether or not an operation uses them.
- Two plugins work together: `typescript` with `onlyEnums` writes the file, and `typescript-operations` takes its enums from it through `enumValues`. With only the settings operations present, all 62 came out, among them every enum the app indexes text by **[ran]**.
- `enumsAsConst` writes constant objects with the same names and values as today. `SportType.TENNIS` still works, and the text `"TENNIS"` is accepted too. (`enumType: "const"` is ignored by the `typescript` plugin **[ran]**.)
- Ten enums in `constants.ts` that copy the schema, plus `ChatRoomRole`, are deleted. `FormMode`, `UnitPreference` and `ParticipationType` stay. `SportFormat` stays as a constant object built from the generated format enums.
- Indexing messages by enum value keeps working, because the values are the same text.
- Changing the twelve enums to constant objects causes 51 type errors, in 6 files **[ran]**.
- Unused enums do not reach the browser: after Turbopack compiled the app with `SportType` coming from the generated file, no browser file contained an enum that nothing uses **[ran]**.
- An enum value newer than an open browser tab shows its message key. That is acceptable while nothing is deployed; decide on a fallback before the first deployment.

**Nullability.** A nullable response field is `T | null` and is never optional, which is the project's rule.

**Update inputs.** A generated field is `T | null | undefined`. `JSON.stringify` drops `undefined`, so omitted, `null` and a value all reach the server as different things. graphql-java keeps the null **[ran]**. The schema cannot say "may be omitted but not null". The server refuses null for these fields **[read]**, so the action's Zod schema must refuse it too:

| Input | Refuses null | Today |
|---|---|---|
| `UpdateUserInput` | `displayName`, `athleticProfileVisibility` | Zod schema exists |
| `UpdateUserPreferencesInput` | all eight fields | Zod schema exists |
| `UpdateGameInput` | `startDate` | **no Zod schema; add one in piece 6** |
| `UpdateTeamInstanceInput` | `name` | **no Zod schema; add one in piece 6** |

**One-of inputs.** Codegen writes a union with one member per choice. Passing two choices fails `tsc` **[ran]**. This removes most of the code that builds `CreateGameInput`.

**Result unions with one success.** `mutationResult` replaces `extractMutationResult`:

```ts
const result = mutationResult(response, "updateUserPreferences", "UpdateUserPreferencesResponse");
if (!result.success) return result;
result.data.preferences; // typed
```

- It checks that the success type exists in the union.
- It refuses to compile if any other member was selected without `message` **[ran]**. That is exactly the `updateUser` bug.
- A failure keeps today's flat fields (`errorType`, `message`, `isAuthorizationError`, `field`, `code`) and adds **`error`, the typed member the server sent**, or null when the request itself failed. Callers read what is specific to one error from there **[ran]**:

```ts
if (result.error?.__typename === "RateLimitedError") result.error.retryAfterSeconds; // number
```

| Caller | Reads from `error` |
|---|---|
| `requestUpload` | `retryAfterSeconds` |
| `confirmUpload`, `confirmGameMediaUpload`, `sendMediaMessage` | `reason` |

An action picks the fields its caller needs. It does not pass `error` on to the browser whole.

**Result unions with several outcomes.** `followUser` has two successes, and one error that counts as success. `mutationResult` refuses it, on purpose **[ran]**. Use `mutationUnion`, which handles request errors only and hands back the typed union for a `switch`:

```ts
const result = mutationUnion(response, "followUser");
if (!result.success) return result;
const { union } = result;
switch (union.__typename) {
  case "FollowUserResponse": return { success: true, type: "followed", user: union.user };
  case "FollowRequestSentResponse": return { success: true, type: "requested", requestId: union.followRequest.id };
  case "FollowRequestAlreadyExistsError": return { success: true, type: "requested", requestId: union.requestId };
  default: return { success: false, errorType: union.__typename, message: union.message };
}
```

`resolveUrl` and `addGameMediaLink` use it too, for `existingGameMediaId`, `errorCode` and `retryAfterSeconds`.

**Hand-written types.**
- Delete `lib/types/` response types and the `Create*Input` / `Update*Input` copies. Components use fragment types.
- Keep types for app-only ideas, such as `FollowListResult` and `FollowStateChange`.
- Keep guards such as `isUserRef`, retyped over the fragment.
- Keep `normalizeGameMedia`, now typed. The aliases remain necessary because the server refuses to merge `String` with `String!`, and generation refuses it as well **[ran]**.
- `Notification` keeps a fallback for an unknown `__typename`, because a server may be newer than an open browser tab.

## 6. Request functions

```ts
export type TypedDocument<TResult, TVariables> = string & {
  readonly __types?: (variables: TVariables) => TResult;
};

interface RequestOptions {
  signal?: AbortSignal;
  cache?: "force-cache" | "no-store";
  next?: { revalidate?: false | 0 | number; tags?: string[] };
}

request(document, variables?, options?)      // no cookies read; public pages
authRequest(document, variables?, options?)  // adds the token when there is a session
// both: Promise<{ data: TResult | null; errors?: GraphQLError[] }>
```

- **Two functions instead of four.** A query and a mutation are the same HTTP request, and the document already says which it is.
- **Variables are required when the operation needs any**, and may be left out otherwise **[ran]**. To pass options without variables, pass `{}` first.
- **`options` includes `signal`,** passed to `fetch`. The grid's save route needs it to cancel.
- **`authRequest` already works for signed-out people:** `getAuthHeaders` returns no header without a session. The `isAuthenticated ? authQuery(q) : query(q)` pairs become one call. Keep `request` where a page must not read cookies.
- **One copy of the token handling.** `getAuthHeaders` moves to `auth-headers.ts`, unchanged, including the rethrow when Keycloak is unavailable. The old and the new functions both import it until the last piece. The spike used a shortened version; do not copy that part from it.
- `send` adds `operationName`, read from the start of the document.
- The error format and `ErrorClassification` stay as they are.

**When an answer has both data and errors:**
- **Mutation:** any error is a failure. `mutationResult` and `mutationUnion` do this.
- **Read:** if the requested field is null, it is a failure. If there is data, show it, and log the errors with the operation name.

These callers ignore errors today **[read]**. Each is brought to the rule in its own slice, with a test: the game page and its stats queries (piece 4), `loadMoreGames` and the profile's game list (5), `loadGameMembers` (6), the chat page (7), the profile page and `fetchCurrentUser` (8).

**Subscriptions.** A small wrapper carries the types and sends the operation name, so no caller names either:

```ts
subscribe(client, GameEventsDocument, { gameId }, { next: (result) => …, error, complete });
```

`gameId` leaves the text, so `useMemo` goes away.

**In the browser:** three subscription strings. `request.ts` stays on the server because it imports `next/headers`.

## 7. Generation and the schema copy

### 7.1 Generated files are git-ignored

`*.generated.ts` goes in `.gitignore` and in ESLint's ignore list, as `messages/en.d.json.ts` is today. They can always be rebuilt from committed files. Committing them would cause a conflict in `inputs.generated.ts` in almost every pair of parallel branches, and `game-events` alone is 55 KB.

| When | How |
|---|---|
| `npm run dev` | `predev` generates once. Then `concurrently --kill-others --names graphql,next "graphql-codegen --watch" "next dev"`. Ctrl-C in a terminal and SIGTERM both stopped every process **[ran]**. Watch mode rebuilt after an edit **[ran]**. |
| `npm run build`, `npm test`, `npm run lint` | `prebuild`, `pretest` and `prelint` run `npm run generate` |
| Type check | New script `npm run typecheck` = generate, `next typegen`, `tsc --noEmit`. The CI job calls it. |
| Playwright | Its server command changes from `npm run dev` to `npm run generate && next dev`: no watcher during tests. CI also runs `npm run generate` first, because specs import generated files. |
| Docker | `npm run build` already covers it |

`npm run generate` first removes any `*.generated.ts` whose `.graphql` file is gone.

A direct `npx vitest` or `npx tsc` uses the files from the last generation. In a new checkout it fails with a missing module, which is clear enough. `CLAUDE.md` will say so.

### 7.2 Keeping the schema equal

The backend keeps its schema in about 30 files. The client keeps one joined copy, so it can build alone. Two scripts share one small Node file:

- **`npm run schema:sync [-- <ref>]`** updates the copy from a named git revision of the backend, by default `origin/main`.
- **`npm run schema:check [-- <ref>]`** writes the same thing to a temporary file, generates against it, and runs `tsc`.

Rules for both:
1. Run `git fetch` in the backend folder first, and stop if it fails. Otherwise "the backend's main" is only what was last fetched.
2. List the files with `git ls-tree` and read them with `git show`. Never read the working tree. This part was run with `origin/main` and gave a valid schema **[ran]**.
3. Write the source commit in the first line.
4. A ref is needed when client and backend change together, as in the grid's paired step.

**Why `schema:check` also runs `tsc`:** a field that becomes nullable keeps every operation valid and makes our types wrong. Generating against the backend's `main` worked in the spike **[ran]**.

**When it runs:**
- **From piece 2 on, in the gate of every piece,** locally, against the backend's `origin/main`.
- **Later, in the client's CI,** on every push and once a day. It fails if the app does not generate or compile against the backend's `main`, and only warns if the copy is old but still fits. This needs a read-only token, which only the owner can create (section 14).
- **Later, in the backend's CI:** check the client's `.graphql` files against a proposed schema, so a breaking change is seen before it merges. It needs the same token.

## 8. Tests

### 8.1 Playwright

`answerGraphQL` keeps its name. A resolver receives `{ operationName, field, query, variables, headers }`. `field` disappears in the last piece.

A typed helper becomes the normal way to answer:

```ts
next.onFetch(answer(GamePageDocument, ({ id }) => ({ data: { game: mockGame({ id }) } })));
```

`answer` matches on the operation name. The variables and the returned data are typed. A wrong variable name or a missing field failed `tsc` in the spike **[ran]**. Mock factories return fragment types, with `Partial<Fragment>` overrides in place of `Record<string, unknown>`, so number ids in mocks stop compiling.

**Strict from piece 2 on.** A new-style request carries `operationName`; an old one does not. So the two can be told apart while both exist:

- **A new-style request that no `answer` handles fails the test.** It gets a 500 that names the operation, and the fixture also records it and fails the test at the end. The 500 alone is not enough, because the app catches errors and shows a message.
- **It never falls through to a default.** There are no default answers for new-style requests.
- **An `answer` that was never used fails the test,** unless marked `{ optional: true }`.
- **What every signed-in page asks for** (such as `me`) is answered by the `authenticatedPage` fixture once that operation is typed. A test asks for that fixture by name, so it is not a hidden default.
- Old-style requests keep today's defaults until the last piece, which deletes them with `withMeGuard` and `withMeGuardMap`.

The matching and the two failures were run as a small simulation in Vitest **[ran]**, not in Playwright. Handlers are tried newest first, and one that returns nothing passes the request on **[read]**.

**Live events.** The socket mocks in `chat.spec.ts` and `game-score-roll.spec.ts` get a typed helper, `eventPayload(GameEventsDocument, data)`. Events are where a null did the damage in section 2.

**Tests that read argument values out of the query text.** They break as soon as the operation moves:

| Place | Reads today | Becomes |
|---|---|---|
| `mock-data/chat.ts`, `mockSendChatMessageResponse` | `content`, `caption`, `replyToId`, `resourceId`, `mediaMessage` | `variables.input` |
| `mock-data/chat.ts`, `mockChatConversationHandler` | `before: "…"` | `variables.before` |
| `chat.spec.ts` lines 85 and 1054 | `before: "msg-0"`, `"room-slow"` | `variables` |
| `follow-requests.spec.ts` line 195 (**in piece 2**) | `after: "…"` | `variables.after` |
| `discover-geolocation.spec.ts` line 20 | the `games(input: …)` block, by pattern | `variables.input.nearLocation`, compared as an object |

**Tests that only look for a field name** (`me`, `user`, `followers`, `chatRoom`, `viewerCan`, `requestUpload`, `gameEvents`) keep working during the move. They change to operation names with their slice. The present field matcher also reads the new document form **[read]**.

### 8.2 Vitest

- 14 files mock `graphql-request` and inspect `__args`. They change to checking the document and the variables: `expect(authRequest).toHaveBeenCalledWith(AddGameEditorDocument, { input: … })`.
- `schema-contract.ts` and `graphql-fragments.test.ts` are deleted in the last piece. Generation now does what they check. `stats-save-selections.test.ts` goes with the grid's C2.
- New tests: the local plugin (nested fragments, stable order, unnamed operation), `request` / `authRequest`, `mutationResult`, `mutationUnion`, and the strict mocks.
- A test that every generated `…Document` is imported somewhere in `src`. The lint rule for unused fragments does not find an unused operation.

### 8.3 Checking that a move loses nothing

The spike has a function that lists every concrete type and field path a document selects. The old and new game page documents gave the same 199 paths **[ran]**. Each piece runs this for its documents and records any difference as deliberate or fixed. It is a working tool under `__tests__/helpers/`, removed in the last piece.

## 9. Going further

| Idea | When | Why |
|---|---|---|
| `operationName` in the request body | **Now** | One line. Spring GraphQL's observation convention reads the operation name from the request **[read]**. |
| Operation name as an HTTP header | **Never** | The same fact twice. |
| ESLint for `.graphql` files | **Now** | `@graphql-eslint` 5 ran on the spike in 1.3 s **[ran]**. Use `operations-recommended`, `no-deprecated`, `no-unused-fragments`. Turn off `require-selections`: it exists for caches keyed by id, which we do not have. |
| ESLint: no new use of the old functions | **Now** | `no-restricted-imports` on `graphql-request`, `graphql-fragments` and `json-to-graphql-query`, with a list of files still allowed. Each piece shortens the list. The deprecation rule needs type-aware linting, which this project does not use. |
| Lint rule for unused fields | **Later** | The available rules expect the client preset's fragment functions **[judgement]**. Fragments beside components make unused fields easy to see in review. |
| `React.cache` | **Now, for two cases** | The game page reads the game twice (title and page). `me` is read by several parts of one page. React does not merge POST requests. Wrap those two loaders and nothing else. |
| Backend cache of parsed operations | **Later, a separate small backend change** | Every request is a new text today, so a cache would never hit. With fixed texts it always will. Work: a `PreparsedDocumentProvider` with a **bounded** cache, registered through `GraphQlSourceBuilderCustomizer`. It must be bounded, or a stranger could fill memory with random texts. |
| Trusted documents (server refuses unknown operations) | **Later: the security pass, before the first deployment** | Strong protection, but it slows daily work while both sides change. |

**Server work for trusted documents.** Codegen can write a list of hashes. The backend loads the list and refuses any text whose hash is missing, in the same `PreparsedDocumentProvider`, which sees both HTTP and WebSocket operations **[judgement]**. It must be off locally, for GraphiQL. Sending only the hash would need more: Spring GraphQL 2.1 rejects a request with no `query` text **[read]**. Sending the text and checking its hash gives the protection without that.

## 10. The spike

Built in a temporary folder. The files worth reusing are in `.superpowers/sdd/typed-graphql/spike/` (git-ignored): the configuration, the plugin, the result helpers, the schema script and the selection comparison. Converted: the game page query (server component), `updatePreferences` (server action with a union result), and `gameEvents`. The chat and notification subscriptions were converted too, because the old builder only leaves the browser when all three are gone. Two conversions kept a cast to the old types, because of the number ids.

### 10.1 Numbers

| Measure | Before | After |
|---|---|---|
| All browser JavaScript | 1,975,694 bytes (609,873 gzip) | 1,970,264 (607,855): **−5.4 KB, −2.0 KB gzip** |
| Browser files containing the query builder | 3 | 0 |
| GraphQL schema code in the browser | none found | none found |
| Whole-app `tsc`, two runs | 12.9 s, 19.4 s | 13.6 s, 12.6 s: no visible change |
| Generation | none | 1.3 s (6 operations), 2.1 s (80 operations) |
| Game page request text | 2,968 characters, id inside | 2,696 characters, same text for every id |
| `settings/actions.ts` | 203 lines | 153 lines |

Installing every candidate added 220 packages and 48 MB, for development only. `npm audit` went from 5 to 9 reports. The final list will be shorter, because the client preset, gql.tada and two unused plugins go. Check the audit again in piece 2.

Packages to keep, pinned to these exact versions and upgraded together:

| Package | Version |
|---|---|
| `@graphql-codegen/cli` | 8.0.0 |
| `@graphql-codegen/near-operation-file-preset` | 6.0.2 |
| `@graphql-codegen/typescript` | 7.0.2 |
| `@graphql-codegen/typescript-operations` | 7.0.5 |
| `@graphql-codegen/plugin-helpers` | 8.0.0 |
| `@graphql-eslint/eslint-plugin` | 5.0.0 |
| `@parcel/watcher` (watch mode; already installed through another package) | 2.6.0 |
| `concurrently` | 10.1.0 |

### 10.2 Errors that now stop the build

```
page.tsx     Property 'sportTyp' does not exist on type … Did you mean 'sportType'?
page.tsx     Type 'number' is not assignable to type 'string'.            (id: 1)
actions.ts   Type '"METRES"' is not assignable to type 'MeasurementUnit | null | undefined'.
generation   Cannot query field "occuredAt" on type "GameEvent". Did you mean "occurredAt"?
             at src/hooks/game-events.graphql:4:5
```

The first three are `tsc` errors **[ran]**; the file names are shortened, since the spike used one test file. The last is from generation, which runs before `tsc` in every script.

### 10.3 One call site, before and after

Before (`updatePreferences`, shortened):

```ts
const gqlInput: Record<string, unknown> = {};
for (const [key, value] of Object.entries(validated)) {
  if (value === undefined) continue;
  if (key === "preferredSports" && Array.isArray(value)) gqlInput[key] = value.map((s) => new EnumType(s));
  else if (enumFields.has(key)) gqlInput[key] = new EnumType(value as string);
  else gqlInput[key] = value;
}
const response = await authMutate({
  updateUserPreferences: {
    __args: { input: gqlInput },
    __typename: true,
    __on: [
      { __typeName: "UpdateUserPreferencesResponse", preferences: preferencesSelection },
      errorFragment,
      invalidInputErrorFragment,
    ],
  },
});
if (response.errors?.length > 0) return mutationErrorFromGraphQLErrors(response.errors);
const data = response.data?.updateUserPreferences;
if (!data) return { success: false, errorType: …, message: "Unexpected response" };
const result = extractMutationResult(data, "UpdateUserPreferencesResponse");
if (!result.success) return result;
return { success: true, preferences: result.data.preferences }; // any
```

After:

```graphql
mutation UpdateUserPreferences($input: UpdateUserPreferencesInput!) {
  updateUserPreferences(input: $input) {
    __typename
    ... on UpdateUserPreferencesResponse { preferences { ...PreferencesFields } }
    ... on Error { ...ErrorFields }
    ... on InvalidInputError { ...InvalidInputErrorFields }
  }
}
```

```ts
const result = mutationResult(
  await authRequest(UpdateUserPreferencesDocument, { input: updatePreferencesSchema.parse(input) }),
  "updateUserPreferences",
  "UpdateUserPreferencesResponse",
);
if (!result.success) return result;
return { success: true, preferences: result.data.preferences };
```

Request body, captured:

```json
{"query":"mutation UpdateUserPreferences($input:UpdateUserPreferencesInput!){…}",
 "variables":{"input":{"measurementUnit":"METRIC","preferredSports":["TENNIS"]}}}
```

### 10.4 Configuration that worked

`codegen.ts`:

```ts
const scalars = { ID: "string", DateTime: "string", Date: "string", JSON: "unknown", Long: "number" };
const operations = {
  scalars, strictScalars: true, useTypeImports: true,
  namingConvention: { enumValues: "keep" }, enumValues: "@/graphql/enums.generated",
};
const config: CodegenConfig = {
  schema: "schema.graphqls",
  documents: "src/**/*.graphql",
  generates: {
    "src/graphql/enums.generated.ts": {
      plugins: ["typescript"],
      config: { scalars, onlyEnums: true, enumsAsConst: true, namingConvention: { enumValues: "keep" } },
    },
    "src/graphql/inputs.generated.ts": {
      plugins: ["typescript-operations"],
      config: { ...operations, generateOperationTypes: false },
    },
    "src/": {
      preset: "near-operation-file",
      presetConfig: { extension: ".generated.ts" },
      plugins: ["typescript-operations", "./codegen/typed-documents.mts"],
      config: { ...operations, importSchemaTypesFrom: "src/graphql/inputs.generated.ts" },
    },
  },
};
```

Generation and the whole-app `tsc` passed with this configuration **[ran]**. `importSchemaTypesFrom` belongs in `config`. In `presetConfig` it is ignored without a message, and every file repeats the input types **[ran]**.

`codegen/typed-documents.mts` (imports left out):

```ts
const pascal = (name: string) => name[0].toUpperCase() + name.slice(1);

export const plugin: PluginFunction<{
  externalFragments?: { name: string; node: FragmentDefinitionNode }[];
}> = (_schema, files, config) => {
  const { definitions } = concatAST(files.flatMap((f) => f.document ?? []));
  const fragments = new Map((config.externalFragments ?? []).map((f) => [f.name, f.node]));
  for (const d of definitions)
    if (d.kind === Kind.FRAGMENT_DEFINITION) fragments.set(d.name.value, d);

  const lines: string[] = [];
  for (const operation of definitions) {
    if (operation.kind !== Kind.OPERATION_DEFINITION) continue;
    if (!operation.name) throw new Error("Every operation needs a name");
    const used = new Set<string>();
    const collect = (node: typeof operation | FragmentDefinitionNode) =>
      void visit(node, {
        FragmentSpread({ name: { value } }) {
          if (used.has(value)) return;
          used.add(value);
          const fragment = fragments.get(value);
          if (!fragment) throw new Error(`Unknown fragment ${value}`);
          collect(fragment);
        },
      });
    collect(operation);
    const text = stripIgnoredCharacters(
      [operation, ...[...used].sort().map((n) => fragments.get(n)!)].map(print).join("\n"),
    );
    const type = pascal(operation.name.value) + pascal(operation.operation);
    lines.push(
      `export const ${pascal(operation.name.value)}Document = ${JSON.stringify(text)} as TypedDocument<${type}, ${type}Variables>;`,
    );
  }
  return {
    prepend: lines.length
      ? [`import type { TypedDocument } from "@/lib/graphql/typed-document";`]
      : [],
    content: lines.join("\n\n"),
  };
};
```

The result helpers' signatures:

```ts
type MutationFailure<TError> = {
  success: false; errorType: string; message: string; isAuthorizationError: boolean;
  field: string | null; code: string | null; error: TError | null;
};

function mutationUnion<TField extends string, TUnion extends Member>(
  response: GraphQLResult<Record<TField, TUnion>>, field: TField,
): { success: true; union: TUnion } | MutationFailure<never>;

function mutationResult<
  TField extends string, TUnion extends Member, TSuccess extends TUnion["__typename"],
>(
  response: GraphQLResult<Record<TField, TUnion>>,
  field: TField,
  successType: Exclude<TUnion, { __typename: TSuccess }> extends ErrorMember ? TSuccess : never,
):
  | { success: true; data: Extract<TUnion, { __typename: TSuccess }> }
  | MutationFailure<Exclude<TUnion, { __typename: TSuccess }>>;
```

## 11. The move

Each piece passes the full gate before it goes to `main`. From piece 2 on the gate includes `schema:check`. Pieces run in order unless noted. "Calls" are today's request calls.

**Before this sequence, already being built: "Catch up with the backend schema".** It syncs the schema copy and fixes problems 2, 3 and 4 of section 2: the 15 fields that became nullable, the chat crash, `EndLivestreamResult`, and `updateUser`. Piece 1 starts after it.

| # | Piece | Contents | Size |
|---|---|---|---|
| 1 | **Ids are strings** | Test first, with string ids in the mocks. Three `z.number()` checks become `z.string().min(1)`, as the other chat actions use. `number` ids become `string` in types, mocks and tests. `Number(selectedUserId)` and `String(userId)` go. `place_id` in the map search stays a number; it belongs to another service. | 89 files name a number id. About 6 type errors in `src` and 435 in unit tests, mostly literals **[ran]** |
| 2 | **Foundation** | Packages, `codegen.ts`, plugin, scripts, CI, lint, `src/lib/graphql/`, `schema:sync` and `schema:check`, strict `answer()`, the selection comparison. `CLAUDE.md` and the skill describe the new way. First user: settings and the follow request list. | 4 calls, about 30 files |
| 3 | **Enums from the schema** | Generated enums replace the copies in `constants.ts`; `SportFormat` rebuilt from them. | 51 type errors in 6 files, plus imports in up to 49 |
| 4 | **Game page and live game** | `GamePage`, ten stats queries, shared game fragments, `GameEvents`, typed `subscribe`, live reducer, `React.cache` for the game. | 14 calls, 1 subscription, about 30 files |
| 5 | **Game lists** | `GameCard` fragment; home, discover, my games, feed, profile games, `loadMoreGames`. | 6 calls and 1 `queryFn`, about 20 files |
| 6 | **Game changes** | Create, update, start, end, finalize, editors, participants, invitations, media, `loadGameMedia`. Two new Zod schemas (section 5). | 28 calls and 1 `queryFn`, about 25 files |
| 7 | **Chat** | Rooms, messages, members, the chat subscription. | 16 calls, 1 subscription, about 20 files |
| 8 | **People, uploads, notifications** | Profile, follow, block, search, `me`, uploads, the notification subscription. | 20 calls, 1 subscription, about 25 files |
| 9 | **Remove the old way** (**waits for the grid's C2**) | Delete `json-to-graphql-query`, `graphql-request.ts`, `graphql-fragments.ts`, the old skill, old helpers, old mock defaults and the import rule's list. Update the `README.md` line and the `add-sport-type` skill. | about 15 files |

The calls in pieces 2 and 4 to 8 add up to 88. The other 20 of the 108 save stats. They are **not converted**, because the grid's C2 deletes the forms and all six stats action files, the ten unused bulk actions included.

**Order and overlap**
- **Enums cannot move.** They come before piece 4, or generated text types would meet the old enums and need a cast at every boundary. They no longer depend on which operations exist, so piece 3 can be built right after piece 2 (section 5).
- **Pieces 5 to 8 do not share call sites.** They do share `src/lib/types/`, the default mocks and the shared fragments. Each piece deletes only the types whose last user it converts.
- `game/actions.ts` is touched by pieces 5 and 6, so those two run one after the other.
- **Piece 9 cannot pass before C2**, because the stats actions still use the old functions. Until then the two styles coexist in those six files only.
- New code uses the new style from piece 2 on.

**No interface change** beyond the bug fixes: no new messages, no new UI components.

## 12. What changes in the stat-entry grid design

The grid design (`.claudedoc/grid-stat-entry/design.md` in the main client checkout) was written before this one. Update these parts before C2 starts.

| # | Grid design says | Resolution |
|---|---|---|
| 1 | §19: C3b syncs the schema from the B7b branch, as a pair | `npm run schema:sync -- <B7b branch>` while both are being built, and `schema:check` with the same ref. After B7b is on the backend's `main`, sync again from the default before C3b is pushed. |
| 2 | §7.2: the save route calls `authMutate` with `signal: request.signal` | `authRequest(SaveBasketballStatsDocument, variables, { signal: request.signal })`. `options` has `signal` (section 6). |
| 3 | §9.2, §9.3, §9.5: `revision` and `version` are `Long!` and are compared with `>=` | They are typed `number`, and they arrive as numbers **[ran]**. The comparison works as written. |
| 4 | §4.1: `statsNodeFields` builds selections at run time | One fragment per stats category (`BasketballStatsRow` and nine more), delivered by piece 4. `statsNodeFields` is dropped. A definition's keys are typed as keys of its fragment, so a column without a field fails `tsc`. |
| 5 | §3.1, §6.1: user ids are `number`, `rosterUserIds: ReadonlySet<number>` | `string` everywhere, `ReadonlySet<string>`. `StatsRowNode` becomes the union of the fragment types. |

**One more, found while checking these:** §9.5 orders rows by `(id, version)`, where a higher id replaces the row. Ids are text, and as text `"10"` sorts before `"9"`. Compare them as numbers at that one place: `BigInt(a.id) > BigInt(b.id)`. Add a test with ids 9 and 10.

Smaller follow-ons: `query` / `authQuery` / `authMutate` in §3.1 and §7.2 become `request` / `authRequest`; `lib/game-live-fields.ts` becomes a fragment in `src/graphql/game.graphql`; tests use the strict `answer()`.

**What C2 needs from this design: the catch-up piece and pieces 1, 2, 3 and 4.** It does not need 5 to 8. From the backend it needs B2, B3 and B4 on `main`, followed by a schema sync. Piece 9 follows C2.

**Backend order to keep:** B5 removes the single-player save mutations. It must not reach the backend's `main` before C2 is on the client's `main`; otherwise `schema:check` fails for every client piece.

## 13. Risks

| Risk | How it is noticed |
|---|---|
| **A field is lost while moving a selection.** The page shows a gap, and a mock that still has the field hides it. | The selection comparison in every piece. `tsc`, once components use fragment types. |
| **The schema copy is wrong, so the types lie.** This is true today. | `schema:check` in every piece's gate; in CI once the token exists. |
| **The id change misses a place where text and number differ:** `===`, a `Set`, a `Map` key, sorting. | `tsc` finds typed cases. The review went through every comparison, `Set`, `Map` and sort in `src` and found none that breaks **[read]**. Mocks with string ids. A click through Message, group chat and follow lists on the real backend. |
| **Old generated files on a developer's machine,** such as one left after its `.graphql` was deleted. Works locally, fails in CI. | CI always starts clean. `npm run generate` removes generated files that have no source file. |
| **A test loses its mock and still passes.** | Strict mocks from piece 2: an unanswered request and an unused answer both fail the test. |
| **A stricter server read of variables.** `"7"` for an `Int` is refused in a variable **[ran]**. | Input types come from the schema. Values from forms go through Zod first. |
| **The near-operation-file preset or our plugin breaks on an upgrade.** | Unit tests for the plugin. Exact versions, upgraded together (section 10.1). |
| **The move stalls halfway with two styles.** The last piece depends on the grid. | The import rule blocks new uses and its file list shows what is left. If the grid is dropped or delayed for long, convert the ten used stat saves and delete the ten unused ones; then piece 9 can go ahead. |

## 14. Decisions and owner actions

**Owner action**
- **Create a read-only token** so each repository's CI can read the other's schema or operations. Until then, `schema:check` runs locally in every piece's gate.

**Rulings made while the owner was away.** They may be revisited.

| Question | Ruling |
|---|---|
| Fix ids first, as one piece | Yes, right after the catch-up piece |
| Convert the stat saves | No. The grid's C2 deletes them. |
| Trusted documents | Later, in the security pass |
| Backend cache of parsed operations | Later, as separate backend work |
| Strict mocks | From the foundation piece on, with no default answers for new-style requests |

**Found in the backend, not part of this work:** `DateTimeScalar.parseValue` and `DateScalar.parseValue` let a Java parsing error escape instead of raising the GraphQL one **[read, by the reviewer]**. A bad date then probably gives a server error rather than a clear message.

## 15. Review findings not taken

Every Critical and Major finding was taken. Three suggestions were taken in a different form:

- **Delete the ten unused bulk stat actions in the foundation piece (M3).** Left to C2. C2 deletes the six files whole, so doing half of it earlier only adds a change to files that are about to go.
- **A separate bug-fix piece holding the id checks, `updateUser` and the chat event (M7).** The catch-up piece takes the last two. The id checks stay with the id types, because their tests need string ids in the mocks, which is the type change.
- **A named list of enums (offered as an option in C1).** All 62 are generated instead. A list would have to be kept up by hand, and unused enums do not reach the browser **[ran]**.

## 16. Sources

- Codegen client preset: https://the-guild.dev/graphql/codegen/plugins/presets/preset-client
- Codegen 5 to 6 migration: https://the-guild.dev/graphql/codegen/docs/migration/operations-and-client-preset-from-5-0
- gql.tada installation: https://gql-tada.0no.co/get-started/installation
- Spring for GraphQL, request execution: https://docs.spring.io/spring-graphql/reference/request-execution.html
- Package versions and peer ranges: npm registry, 2026-12-21. Library behaviour: `graphql-java-26.1.jar` and `spring-graphql-2.1.0.jar`.
