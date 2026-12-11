# Log a Game You Played: web client design (W2a)

Status: design, not built. Revised on 2026-12-10 against the adversarial review and the Web Interface Guidelines review in this folder; §25 answers every finding.

**Starting point.** W2a starts from `main` **after client #128** (`chore/schema-sync-0109-b2a2c`) is merged. #128 syncs `schema.graphqls` with backend B2a-2c (#210) and renders `AddedToGameNotification`, selecting its nullable `game` under the alias `addedToGame` and handling a null game or adder. This design does not re-plan that work. It builds on it in two ways:

- **The alias pattern.** No selection added or changed here puts a nullable and a non-null field with the same response name in one selection set. Where that would happen, the nullable field gets an alias, as #128 does for `addedToGame`.
- **The schema-contract helper.** Every selection this design adds or changes gets a test with `validateOperation` from `__tests__/helpers/schema-contract.ts`, as #128 does for the notification operations (§16.1).

Sources:

- `requirements.md` in this folder. Rule numbers such as E1, L4, P14, T3 and C3 refer to it.
- Backend `playground-backend/.claudedoc/0109-log-played-game/design.md`: §10, the PR table, row B2a-2 "Client follow-up".
- Backend `plan-B2a-1.md`: D4, D5, D7 and D8.
- Backend `plan-B2a-2.md`: DC14 and the client follow-up.
- Backend SDL, which is the contract: `game.graphqls`, `schema.graphqls`, `errors.graphqls`, `statistics.graphqls`, `user.graphqls`.
- `design-adversarial-review.md` (cited as Adv C1, Adv M1, Adv m1 …) and `design-guidelines-review.md` (cited as GL M1, GL S1, GL C1 …) in this folder.

Where a document disagrees with the SDL, the SDL wins. Each such case is listed in §17.

---

## 0. Summary

W2a delivers, in eighteen pull requests (§21), all after client #128:

- the create-page choice (E1–E5);
- the log flow (§4–§6), including "Skip, No Score";
- everything a logged game needs on the pages that already exist:
  - date-only rendering;
  - "Played … · Recorded by";
  - "No score recorded" with Add Score;
  - guests, including singles guests;
  - "Former player";
  - Remove Me (T3/T4);
  - the organizer's removal confirmation (C3, always shown on recorded games, §8.4);
  - "Add Players" with the P14 label;
  - unguessable share links (`?t=`), with Copy Link and a manual-copy fallback;
  - an edit form that no longer breaks on logged games;
  - the date played in the "added you" notification (T1), on top of #128.

Build order is by dependency and risk:

1. **Display first**, so every page renders logged games correctly before the app can create them. Logged games already exist through the API since B2a-1 and B2a-2.
2. **The unsaved-changes guard, proven on today's create form.** It is the riskiest client piece (R1), so it is built and tested on all three engines before the flow depends on it.
3. **The viewer's time zone**, with the test fixtures that keep every spec stable.
4. **Share links**, then Copy Link. Until they ship, an "Anyone with the link" game can't be opened by anyone outside it.
5. **Participants, people search, then Add Players.**
6. **The log flow**, in nine pull requests: the action, the shared score rules, the form rules, the sides and the other sections (no screen yet), then the route, unknown outcomes, drafts, and the score. Its route ships unlinked, but complete enough to be safe when reached directly (§21).
7. **The create-page choice**, which exposes the flow.

---

## 1. How the required skills shaped decisions

| Skill | Where it changed the design |
|---|---|
| `vercel-react-best-practices` | **`async-parallel` and one request:** the game page sends `me { id }` and `game` in **one** GraphQL document (they were two sequential requests), so an expired token is refreshed once, then one stats wave with one document per sport (§9.2).<br>**`server-cache-react`:** `generateMetadata` and the page share one `React.cache` game loader. Today they make two different requests (§9.2).<br>**`server-serialization`:** the log page passes only `currentUser` (`UserRef`), `today` and the zone it was computed in to the client form, never a `GameDetail`.<br>**Input validation in server actions:** every action this design adds or changes (`logGame`, `removeMe`, `addPlayersToSide`, `loadGameMedia`, `updateParticipantScores`) re-parses its input with a strict Zod wire schema. Every value that becomes an `EnumType` is checked against its enum list, and no client object is ever spread into a query, because `json-to-graphql-query` writes object keys raw (§7.3, security note).<br>**`rerender-lazy-state-init`:** `requestId` is created by `useState(() => newRequestId())`.<br>**`rerender-derived-state`:** the guard subscribes to one derived boolean, `dirty`, through `useStore` (§11).<br>**`bundle-dynamic-imports` (not used):** the two score-field components are small and are imported statically; a dynamic import would add a round trip and a skeleton flash at the moment a phone user picks a sport (Adv m10).<br>**`rendering-hydration-no-flicker`:** the client's local "today" replaces the server's only in an effect after hydration, through `form.reset`, never in render (§5.3).<br>**`rendering-conditional-render`:** ternaries, not `&&` with numbers. |
| `web-design-guidelines` | The original design could not fetch the guidelines. The guidelines review (GL) fetched them on 2026-12-11 and every Must fix and Should fix is applied here. Among them (§13):<br>- labels on every control, sides as `FieldSet`s with a legend;<br>- one live announcement at a time: field errors are not live regions, focus carries them (§7.4);<br>- focus never falls to `<body>` when a control disappears (§7.10);<br>- 44 × 44 px targets, stated per control;<br>- `<a>`/`<Link>` for navigation, `<button>` for actions;<br>- warn before leaving with unsaved changes, including browser Back (§11);<br>- `prefers-reduced-motion` on toasts, skeletons and every dialog and popup;<br>- curly quotes, "…", non-breaking spaces in "Side 1", ICU plurals and `{count, number}`;<br>- `break-words` with `line-clamp-2` on names, not `truncate` with `title`;<br>- one `scroll-padding-bottom`, so the sticky Save bar never covers the focused field. |
| `shadcn` | **Form structure:** `FieldGroup`/`Field`/`FieldSet`/`FieldLegend`, with `data-invalid` and `aria-invalid`.<br>**Messages:** `Alert` for form-level errors, not a hand-made red div. `Badge` for "Guest". `Empty` for empty rosters.<br>**Dialogs and loading:** `AlertDialog` for T3, C3 and Discard, Cancel first and focused. `Skeleton` in `loading.tsx`.<br>**Layout:** `gap-*`, not `space-y-*`. `data-icon` on icons inside buttons.<br>**Choice controls:** `RadioGroup`, not `ToggleGroup`, for sport, format and visibility, because they are required single choices with arrow-key movement.<br>**BaseUI:** the `render` prop, not `asChild`; `focusableWhenDisabled` on pending buttons; `Combobox.Status` for the search's status line. |
| `json-to-graphql-query-guidelines` | Each union is selected with `__on`, with `__typename` at the top. `EnumType` for enums, only after an enum-list check. Existing fragments are reused (`errorFragment`, `invalidInputErrorFragment`, `userRefFragment`, `profilePictureThumbnailFragment`). **One error-selection list per result union**, never a list shared between unions (Adv C1). `__aliasFor` wherever a nullable and a non-null field would share a response name. The exact `logGame` object is in §7.3. |
| `better-auth-best-practices` | Every page, action and route handler checks the session on the server. An `UNAUTHORIZED` from `authMutate` usually means the refresh token expired, but `getAuthHeaders` also returns no header on a passing Keycloak failure, so the copy does not claim to know which (§7.4). The form then saves an account-bound draft and offers Sign In instead of losing entries (§7.6). Sign-out clears every game draft. |

---

## 2. Routes and entry points

| Route | File | Renders | Signed out |
|---|---|---|---|
| `/game` | `src/app/[locale]/game/page.tsx` (rewritten) | H1 "Create Game". Two choice cards, "Plan a Game" and "Log a Game You Played". No form fields, nothing preselected (E1). | `redirect("/")`, as today |
| `/game/plan` | `src/app/[locale]/game/plan/page.tsx` (new; today's `/game` body moves here) | Back link "Back to Create Game" to `/game`, H1 "Plan a Game", `CreateGameForm` | `redirect("/")` |
| `/game/log` | `src/app/[locale]/game/log/page.tsx` (new), plus `loading.tsx` | Back link "Back to Create Game" to `/game`, H1 "Log a Game You Played", `LogGameForm` | `redirect("/")` |
| `/game/[id]` | existing | Now reads `?t=` (§9) | A logged PUBLIC game opens with a valid `?t=`. Otherwise the behaviour is today's: redirect home. |

**Page structure (GL S13).**

- The locale layout already renders `<main id="main-content">`. The three create pages wrap their body in `<div className="mx-auto max-w-2xl px-4 py-8">`, not a second `<main>`. Today's `/game` page has the nested `<main>`; the PR that rewrites it fixes it.
- Each route has its own `generateMetadata` title: `/game` "Create Game", `/game/plan` "Plan a Game", `/game/log` "Log a Game You Played", each with the app's title suffix (§14 `game.create.meta.*`).

**The back control (Adv M4, GL M2).** On `/game/plan` and `/game/log` the back control is a link, not today's `BackButton`:

- `BackButton` gains an optional `href` prop. With `href` it renders an i18n `Link` (an `<a>`) styled with `buttonVariants({ variant: "ghost" })` and an `aria-hidden` arrow. Without it, it stays a button, but its `router.back()`/`router.push("/games")` is wrapped in `confirmNavigation` (§11), so any future page that pairs the button form with a guarded form still asks first (W2a-2).
- The label is "Back to Create Game" (`game.create.backToCreate`), not "Back".
- Being an anchor, it is caught by the guard's link interception (§11), keeps Cmd/Ctrl-click and middle-click, and always goes to `/game`. Today's button goes to `/games` whenever `document.referrer` is not same-origin, which on soft navigations it usually isn't.

**The choice cards (E1, GL C6).** Each card is an `<h2>` holding the `Link` (the title is the link's whole accessible name), plus a `<p>` description tied to the link with `aria-describedby`. The link stretches over the card with `after:absolute after:inset-0`, so the whole card is the target. Cards have a `hover:` background and the X16 `focus-visible` ring.

**Why separate routes, not `?mode=`:**

- Each form gets its own address (E2), and a reload keeps it.
- Back returns to the choice through ordinary history.
- Each page loads only its own form's JavaScript.
- `/game/plan` and `/game/log` are static segments, so they take precedence over `/game/[id]`. Ids are numeric, so nothing collides.

**Signed out.** A signed-out visitor gets today's behaviour, a redirect to `/`, which has sign-in.

- The app has no sign-in page that takes a return URL.
- Adding one is out of W2a's scope; it is listed in §19.

**Entry points.** Every existing "Create Game" entry already links to `/game` and now reaches the choice.

- **Navbar, Games page header, feed empty state:** unchanged.
- **FAB and tab bar on the form routes (Adv M5, GL M1):** `src/lib/game-form-routes.ts` exports `isGameFormPath(pathname)`, true for `/game/plan` and `/game/log`.
  - **Hidden below `lg` only (Adv N3).** On `lg` screens the tab bar is the static row of Feed, Games, Messages and Profile links under the navbar (`tab-bar.tsx:66-67`), and the navbar itself links only to `/` and `/game`; nothing on desktop covers the Save bar. So the form routes hide these only where they would cover it.
  - `tab-bar.tsx`: when `isGameFormPath`, adds `max-lg:hidden` to the `<nav>` instead of returning null. On phones the tab bar is `fixed bottom-0 z-40` and slides back in on every scroll up, so it would cover the sticky Save bar (§7.1); on desktop the section links stay and the layout does not jump. The forms keep the top navbar and the back link.
  - `new-game-fab.tsx`: `isFabPage` returns false when `isGameFormPath`. Today it returns true for every `/game/*`, so the FAB would sit over the Save bar. The FAB is already `lg:hidden`, so this hides it on phones and changes nothing on desktop, the same effect as adding `max-lg:hidden`.
  - Both changes ship in the PR that introduces the first form route that needs them: `/game/log` in W2a-14, and the helper already lists `/game/plan`, which until W2a-18 is served by `/game/[id]` and shows not-found.
  - The body keeps its `pb-16` on these routes. It only leaves an empty 64 px strip after the footer: a `sticky bottom-0` bar is positioned against the viewport, not the body's padding, so it still sits at the screen's bottom edge.
- **Profile Game History empty state (E3):** `GameHistory` gets an `isOwnProfile` prop from `user/[username]/page.tsx`, which already computes it. The owner sees "Log a Game You Played" (to `/game/log`) next to the existing action. Visitors see the existing action only.

**Past-date nudge (E4), in Plan a Game.**

- **When it shows:** when the picked start is earlier than now, an inline `Alert role="status"` (polite; the props spread after the component's default `role="alert"`) appears under the date field, tied to the date trigger with `aria-describedby`: "That time has passed. Log it as a game you played?" (GL S14). It is not an error and does not interrupt.
- **The switch is a link:** **Log It Instead** is `<Link replace href={logHref} className={buttonVariants({ variant: "outline" })} >` with `min-h-11`, where `logHref` is `/game/log?sport=…&format=…&date=YYYY-MM-DD&time=HH:mm` built from the current values.
- **History stays right (Adv M3, GL S9 item 2):** the link's `onClick` calls `event.preventDefault()`, then `await guard.release()` (which drops the guard's history entry if it pushed one, §11), then `router.replace(logHref)`. Back from the log form then returns to the choice, not to the abandoned plan form (E2). The switch skips the Discard dialog, because the user chose to switch and the main entries carry over. Modified clicks (Cmd/Ctrl, middle) are left to the browser and open a new tab.
- **What carries over:** the time as well as the date. See departure D3.
- **Planning stays allowed:** the user can ignore the message and plan the past game (E4). The form never switches by itself (E5).
- **How the log page reads the values:** it validates them on the server with `logPrefillSchema`, built with `z.enum` (never `value in SportType`, which accepts `"toString"`, Adv m1):
  - `sport` is `z.enum(SportType)`;
  - `format` must be in `getFormats(sport)`;
  - `date` is `YYYY-MM-DD`, within today back to 2 years in the server's zone for the viewer (§5.2); the client re-checks it in its own zone;
  - `time` is `HH:mm`.
  - An invalid value is dropped silently.

**W3 attaches here.** "Record the Result" will render the same `LogGameForm` with `mode: "record"`, a `gameId` and initial values built from the game (§7.9).

---

## 3. Component hierarchy (new and changed files)

```
src/app/[locale]/game/
  page.tsx                         CHANGED  choice page (server); drops the nested <main>
  plan/page.tsx                    NEW      today's create page, H1 "Plan a Game"
  log/page.tsx                     NEW      server: session, me, today-in-zone, prefill → <LogGameForm>
  log/loading.tsx                  NEW      Skeleton of the sections + hidden "Loading…" status
  log-actions.ts                   NEW      "use server" logGame
  actions.ts                       CHANGED  createGame uses buildSportMetadataInput; selections add new fields; loadGameMedia takes a validated token; updateGame selects InvalidInputError
  participant-actions.ts           CHANGED  removeMe; addPlayersToSide; updateParticipantScores gains a wire schema (existing actions keep their selections)
  [id]/page.tsx                    CHANGED  ?t=, one me+game document, cache loader, metadata
  [id]/load-game.ts                NEW      getGamePage = cache(...), loadGameStats(...)
src/app/api/users/search/route.ts  NEW      GET people search for PlayerSearch (§8.1)

src/components/game/
  back-button.tsx                  CHANGED  optional href → renders a Link; button form uses confirmNavigation
  create-game-form.tsx             CHANGED  PastDateNudge, unsaved-changes guard
  past-date-nudge.tsx              NEW
  discard-changes-dialog.tsx       NEW
  game-card.tsx                    CHANGED  date-only, <time>, no 0–0 when !scoreRecorded, gameHref
  game-detail-hero.tsx             CHANGED  Played … · Recorded by, date helper
  game-score-block.tsx             CHANGED  No score recorded; Add Score (W2a-17); bestOf fallback
  recorded-score-form.tsx          NEW      Add Score on recorded games, built on the flow's score fields (W2a-17)
  game-detail-actions.tsx          CHANGED  passes recorded/logged flags to UpdateGameForm; Copy Link
  copy-game-link-button.tsx        NEW
  share-link-dialog.tsx            NEW      manual-copy fallback (GL M6)
  update-game-form.tsx             CHANGED  recorded/logged branches
  visibility-radio-group.tsx       CHANGED  `options` prop, descriptions by aria-describedby, rotation warning
  game-participants.tsx            CHANGED  currentUserId nullable (read-only on logged games), hoisted dialogs
  individual-participant-list.tsx  CHANGED  guests shown, Remove Me, C3, Add Player
  team-card.tsx                    CHANGED  guest rows, Remove Me, C3, Add Players, empty roster copy, destructive button fix
  remove-me-dialog.tsx             NEW      T3
  remove-player-dialog.tsx         NEW      C3, always on recorded games
  add-players-dialog.tsx           NEW      accounts onto an existing side, P14
  player-search.tsx                NEW      accessible combobox (log flow + add players)
  score/participant-utils.ts       CHANGED  guest suffix in text names
  live/game-detail-client.tsx      CHANGED  subscription gating, token to media, token rotation in the URL
  live/game-live-reducer.ts        CHANGED  merges scoreRecorded, shareToken
  game-media-section.tsx           CHANGED  forwards shareToken to loadGameMedia; "This link no longer works"
  game-stats.tsx                   CHANGED  ST5 empty copy on recorded games
  scoreboard/*-score-form.tsx      CHANGED  import schemas from src/lib/score (no UI change)
  log/log-game-form.tsx            NEW      client root of the flow
  log/sport-section.tsx            NEW
  log/when-section.tsx             NEW      incl. the time-zone fallback select
  log/sides-section.tsx            NEW
  log/side-editor.tsx              NEW
  log/player-chip.tsx              NEW
  log/score-section.tsx            NEW
  log/totals-score-fields.tsx      NEW      basketball, football, baseball
  log/sets-score-fields.tsx        NEW      tennis, pickleball, volleyball
  log/details-section.tsx          NEW      caption + location
  log/visibility-section.tsx       NEW
  log/save-bar.tsx                 NEW
  log/saved-earlier-alert.tsx      NEW      "This game was already saved" (§7.6)
src/components/notification/notification-item.tsx  CHANGED  AddedToGame shows the date played (on top of #128)
src/components/profile/game-history.tsx            CHANGED  isOwnProfile, E3 link
src/components/playground/new-game-fab.tsx         CHANGED  hidden on the form routes
src/components/playground/tab-bar.tsx              CHANGED  max-lg:hidden on the form routes (desktop row stays)
src/components/playground/time-zone-sync.tsx       NEW      keeps the tz cookie current
src/components/playground/user-avatar-menu.tsx     CHANGED  clears game drafts on sign-out
src/components/auth/auth-button.tsx                CHANGED  clears game drafts on sign-out
src/components/search/navbar-search.tsx            CHANGED  router.push wrapped in confirmNavigation
src/components/search/mobile-search-overlay.tsx    CHANGED  same
src/components/ui/toast.tsx                        CHANGED  motion-reduce
src/components/ui/skeleton.tsx                     CHANGED  motion-reduce:animate-none
src/components/ui/combobox.tsx                     CHANGED  exports ComboboxStatus
src/app/globals.css                                CHANGED  reduced motion for dialog/popup slots; --destructive-foreground; save-bar scroll padding
src/app/[locale]/layout.tsx                        CHANGED  mounts <TimeZoneSync/>
src/i18n/request.ts                                CHANGED  timeZone from cookie

src/hooks/use-unsaved-changes-guard.ts             NEW
src/hooks/use-announcer.tsx                        NEW      one polite status region per form
src/lib/navigation-guard.ts                        NEW      confirmNavigation registry for router.push outside the form
src/lib/game-form-routes.ts                        NEW      isGameFormPath
src/lib/game-draft.ts                              NEW      account-bound sessionStorage drafts
src/lib/game-date.ts                               NEW
src/lib/time-zone.ts                               NEW
src/lib/game-links.ts                              NEW
src/lib/request-id.ts                              NEW
src/lib/game-metadata-input.ts                     NEW      (extracted from createGame)
src/lib/score/score-schemas.ts                     NEW      (extracted from the six score forms)
src/lib/score/score-metadata.ts                    NEW
src/lib/score/score-wire-schema.ts                 NEW      strict ParticipantMetadataInput schema (server)
src/lib/score/best-of.ts                           NEW
src/lib/log-game/log-game-schema.ts                NEW      form schema (client)
src/lib/log-game/log-game-wire-schema.ts           NEW      action input schema (server)
src/lib/log-game/build-log-game-input.ts           NEW
src/lib/log-game/log-game-errors.ts                NEW
src/lib/participant-errors.ts                      NEW
src/lib/types/game.ts                              CHANGED
src/lib/types/feed.ts                              CHANGED
src/lib/types/notification.ts                      CHANGED  AddedToGame game gains startDate, startDay
src/lib/types/log-game.ts                          NEW
src/lib/constants.ts                               CHANGED  GameOrigin, LOG_* limits
src/lib/graphql-fragments.ts                       CHANGED  gameRecordingFields; AddedToGame alias gains startDate startDay
messages/en.json                                   CHANGED
```

There is no shared `playerAddErrorFragments` list: each mutation's error selection sits beside its action, one per result union (§8.5, Adv C1).

---

## 4. Types

### 4.1 Response types (`src/lib/types/game.ts`, `feed.ts`, `constants.ts`)

```ts
export enum GameOrigin { PLANNED = "PLANNED", LOGGED = "LOGGED" }

export interface GameRecording {
  recordedBy: UserRef | null;
  recordedAt: string;
}

// GameNode (cards) and FeedGameNode gain:
startDay: string | null;        // "YYYY-MM-DD" when no time is known
scoreRecorded: boolean;
shareToken: string | null;

// GameDetail gains (in addition to the GameNode fields):
origin: GameOrigin;
recording: GameRecording | null;
selfRemovedUsers: UserRef[];
```

`src/lib/types/notification.ts` (on top of #128): `AddedToGameNotification.addedToGame` becomes `AddedToGameGame | null`, where `AddedToGameGame = NotificationGame & { startDate: string; startDay: string | null }`. The other notifications keep `NotificationGame`, because their `game` is selected without the new fields.

`isRecorded(game) = game.recording != null`. This holds for games logged now and for games recorded later through "Record the Result" (W3).

The two flags gate different things:

- **`isRecorded`** gates the score, date and stat-mode rules (START_NOT_EDITABLE, STAT_ENTRY_MODE_FIXED) and the T3/C3 copy.
- **`isLogged(game) = game.origin === GameOrigin.LOGGED`** gates the two-option visibility.

### 4.2 Log flow types (`src/lib/types/log-game.ts`)

```ts
export type LogPlayer =
  | { kind: "self"; key: "self" }
  | { kind: "account"; key: string; user: UserRef }
  | { kind: "guest"; key: string; name: string };          // W2b adds guestId?: number

export interface LogSide {
  name: string;                // team formats only; "" = unnamed
  players: LogPlayer[];
}

export interface LogSetScore { a: string; b: string; tiebreakA: string; tiebreakB: string }

export type LogScoreValue =
  | { shape: "totals"; a: string; b: string }
  | { shape: "sets"; sets: LogSetScore[] };

export interface LogGameFormValues {
  sport: SportType | null;
  format: SportFormat | null;          // null for baseball
  date: string;                        // "YYYY-MM-DD"
  showTime: boolean;
  time: string;                        // "" or "HH:mm"
  timeZone: string | null;             // null = the device's zone; set only through the fallback select (§5.3)
  sides: [LogSide, LogSide];
  scoreSkipped: boolean;
  scoreByShape: { totals: LogScoreValue | null; sets: LogScoreValue | null };   // §7.2: a sport change never wipes the other shape
  description: string;
  location: LocationFormValue | null;  // locationSchema's type from game-form-fields.tsx
  visibility: GameVisibility.PUBLIC | GameVisibility.PRIVATE;
}

export type LogGamePlayerInput = { userId: number } | { newGuestName: string };

export interface LogGameActionInput {
  requestId: string;
  sport: SportType;
  format: SportFormat | null;
  bestOf: 3 | 5 | null;                // always set for tennis, pickleball, volleyball; null for the others (§7.3)
  start: { date: string; at: string | null; timeZone: string };
  sides: [LogGameSideActionInput, LogGameSideActionInput];
  description: string | null;
  location: LocationFormValue | null;
  visibility: GameVisibility.PUBLIC | GameVisibility.PRIVATE;
}
export interface LogGameSideActionInput {
  name: string | null;
  players: LogGamePlayerInput[];
  score: ParticipantMetadataInput | null;
}

export type LogGameFailure =
  | { kind: "invalidInput"; field: string | null; code: string | null; message: string }
  | { kind: "userNotFound"; userId: number }
  | { kind: "playerNotAddable"; userIds: number[] }
  | { kind: "rateLimited"; retryAfterSeconds: number }
  | { kind: "invalidSportConfig"; message: string }
  | { kind: "unauthorized" }
  | { kind: "forbidden" }                  // only from a replay: an earlier call with this id saved the game (§7.6, Adv N2)
  | { kind: "invalidTimeZone" }            // the action's own zone check failed (§7.3 step 2, Adv N4)
  | { kind: "badRequest"; message: string }
  | { kind: "unexpected" };                // outcome unknown: fetch failed, non-2xx, bad JSON, INTERNAL_ERROR, unknown __typename

export type LogGameActionResult =
  | { success: true; gameId: number; shareToken: string | null; savedEarlier: boolean }   // §7.6
  | { success: false; failure: LogGameFailure };

export type LogErrorTarget =
  | { at: "form" } | { at: "sport" } | { at: "date" } | { at: "time" } | { at: "timeZone" }
  | { at: "side"; side: 0 | 1 } | { at: "sideName"; side: 0 | 1 }
  | { at: "player"; side: 0 | 1; key: string }
  | { at: "score" } | { at: "caption" } | { at: "visibility" };

export interface MappedLogError { target: LogErrorTarget; message: string }
```

**Why string inputs for scores.** Score values are strings while being edited, so an empty input stays empty rather than becoming `0`. They are converted to numbers only by the schema.

The existing forms set `0` on an empty input. That rule is not copied: on a log form a blank must mean "no score".

---

## 5. Date and time-zone handling

### 5.1 Showing dates (`src/lib/game-date.ts`)

```ts
type Formatter = ReturnType<typeof useFormatter>;      // same shape server-side via getFormatter()
export function calendarDayToDate(day: string): Date   // Date.UTC(y, m-1, d)
export function formatGameDate(
  format: Formatter,
  game: { startDate: string; startDay: string | null },
  style: "card" | "hero" | "short" | "notification",
): string
export function isDateOnly(game: { startDay: string | null }): boolean
```

**Date-only games** (`startDay != null`):

- format `calendarDayToDate(startDay)` with `timeZone: "UTC"` in the options;
- never include hour or minute.

The calendar day is then the same for every viewer in every zone (A6). No "12:00 AM" appears (L3).

**Timed games:** format `new Date(startDate)` in the viewer's zone (§5.2).

**Styles:**

| Style | Options | Example |
|---|---|---|
| `card` | `year numeric, month short, day numeric`, plus `hour/minute 2-digit` when timed | "Nov 22, 2026" |
| `hero` | `weekday long, year numeric, month short, day numeric`, plus the time and `timeZoneName: "short"` when timed (GL C2: a link viewer abroad then sees which zone the time is in) | "Sunday, Nov 22, 2026"; timed: "Sunday, Nov 22, 2026, 6:30 PM CST". The requirement's example says "Saturday", but Nov 22, 2026 is a Sunday. |
| `short` | as used today for upcoming cards | |
| `notification` | `month short, day numeric` | |

`gameDateTimeAttr(game)` returns the `dateTime` value for a `<time>` element: `startDay` ("2026-11-22") for date-only games, the ISO instant for timed ones. Cards and the hero wrap their dates in `<time dateTime>` (GL C2).

A server-rendered **timed** date also carries `data-tz-sensitive` on its `<time>` element. `TimeZoneSync` uses it to decide whether a first visit needs a refresh (§5.2). Date-only dates never carry it: they are the same in every zone.

**Where it applies.** Every site that reads `startDate` goes through this helper:

- `game-card.tsx`. It serves the activity feed, Discover, the games list and profile history;
- `game-detail-hero.tsx`, including the `formattedDate` it passes to `GameHeroContent`;
- the AddedToGame item in `notification-item.tsx`. #128 renders it as "{name} added you to a {sport} game" with no date. T1 needs the date played, so W2a-1 adds `startDate` and `startDay` inside the existing `addedToGame` alias (the alias keeps the nullable `game` apart from the non-null `game` of `GameStartedNotification` and `GameInvitationReceivedNotification`), formats it with the `notification` style, and changes the body to "… added you to a {sport} game on {date}" and the title to "Added to a Game" (requirements §16; #128 has "Added to Game"). A null game keeps #128's "added you to a game" with no link.

**`game-card.tsx` change (A3).** `format.relativeTime` is used only when the game is timed (`!isDateOnly`). A date-only game never reads "x hours ago".

**W4 attaches here.** W4 replaces the card's `metaDate` branch with the §10.1 relative-day wording. It adds a `"cardRelative"` style to this helper, with "Today", "Yesterday" or a weekday from the calendar day for date-only games. No caller changes.

The edit form keeps sending `startDate` only for games that are not recorded (§10.4). The pages that only select `startDate` and pass it on (`page.tsx`, `games/page.tsx`, `feed/actions.ts`, `user/[username]/page.tsx`, `game/actions.ts`) gain `startDay`, `scoreRecorded` and `shareToken` in their selections (§9.4).

### 5.2 The viewer's time zone on the server (A6, second half)

**The gap today.** `src/i18n/request.ts` sets no `timeZone`, so server components such as the game hero format times in the server's zone. A6 requires that "a game logged with a time shows that moment in each viewer's own time zone".

**The change:**

- **`src/lib/time-zone.ts`:**
  - `TIME_ZONE_COOKIE = "tz"`.
  - `isValidTimeZone(v)`: the cookie is user-controlled, so the server checks it against **the runtime's own list of zones** before any use (Adv m6):
    - `typeof v === "string"` and at most 64 characters;
    - `canonical = new Intl.DateTimeFormat("en-US", { timeZone: v }).resolvedOptions().timeZone`, inside `try` (a throw means invalid);
    - `SUPPORTED_TIME_ZONES.has(canonical)`, where `SUPPORTED_TIME_ZONES = new Set([...Intl.supportedValuesOf("timeZone"), "UTC"])` is built once per module.
    - Canonicalising first accepts the aliases a browser may report (for example `Asia/Calcutta`), because the list and `resolvedOptions` come from the same runtime. It rejects offsets such as `+05:00` (runtimes that implement ECMA-402 offset zones accept them in `Intl.DateTimeFormat`, but they are not in the list), `Etc/Unknown` and anything else.
  - `todayInZone(tz): string`.
  - `localDateParts(date, tz)`.
- **`src/i18n/request.ts`:** reads the cookie through `cookies()` and returns `timeZone: isValidTimeZone(tz) ? tz : "UTC"`. `NextIntlClientProvider` inherits it, so server and client format identically, with no hydration mismatch.
  - The `[locale]` layout already reads `headers()`, so every route is already dynamic. Reading a cookie costs nothing extra.
- **`src/components/playground/time-zone-sync.tsx`:** a client component in the layout.
  - After hydration it compares `Intl.DateTimeFormat().resolvedOptions().timeZone` with the cookie.
  - When they differ and the device zone passes the client's own `isValidTimeZone`, it writes the cookie (`Path=/; Max-Age=31536000; SameSite=Lax`).
  - It then calls `router.refresh()` once, **only if** the page contains an element with `data-tz-sensitive` (a server-rendered timed date, §5.1). Pages without one need no refresh; their next navigation renders in the right zone (Adv M10).

**What a first-time visitor sees, and for how long.** "First time" means no `tz` cookie yet, or a device whose zone has changed since the cookie was written (travel).

- **Date-only games, relative times, and every page without a timed game date:** correct from the first byte. Date-only games are formatted in UTC on purpose (§5.1), and relative times ("2 hours ago") do not depend on the zone.
- **Timed game dates (the hero's "Played … 6:30 PM", card times):** the first render shows them in UTC, labelled with "UTC" in the hero (the `hero` style names the zone). After hydration `TimeZoneSync` writes the cookie and refreshes once; the times then change once to the viewer's zone. That takes one server round trip after hydration: well under a second on broadband, a few seconds on a slow phone connection. The page does not move otherwise and nothing the user typed is lost (a refresh keeps client state).
- **Every later page in that browser** is right from the first byte.
- **The log form** never shows a wrong "today" to a pristine form: it corrects its default date in the browser after hydration (§5.3).
- A first visit by **link** to a logged game is the common case for this, because link viewers are often new. A date-only logged game, the usual kind, shows no change at all.

**Tests (Adv M10).** Every Playwright context starts without cookies, so without care every page of every spec would refresh once after hydration. The base fixture in `tests/fixtures/test-fixtures.ts` overrides `context` to add `tz` = the context's `timezoneId` option, or `"UTC"` when none is set, before the page is used. All specs import `test` from that file, so all are covered. **`playwright.config.ts` sets `use: { timezoneId: "UTC" }`** in the same PR (W2a-3), so a context with no per-describe `timezoneId` runs in UTC rather than the host's zone and always agrees with the cookie; otherwise, on a developer machine not set to UTC, `TimeZoneSync` would rewrite the cookie and refresh on every timed page (Adv N6). The fixture then simply mirrors `timezoneId`. One dedicated spec, `time-zone-first-visit.spec.ts`, clears the cookie, opens a timed logged game under `timezoneId: "America/Chicago"`, and asserts that the hero first reads the UTC time, then the Chicago time, that exactly one RSC refresh request was made, and that the cookie is set. A second case asserts that a page with no timed date makes no refresh.

### 5.3 Sending dates (log flow)

- **Time zone:** `timeZone = values.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone`, read at submit.
- **Date:** `date` is the native date input's value, `YYYY-MM-DD` in local calendar terms.
- **Time:** `at` is `null` without a time. With a time it is the wall time `date`+`time` in `timeZone`, turned into an instant (`zonedWallTimeToInstant` in `time-zone.ts`; with the device zone that is `new Date(y, m-1, d, hh, mm).toISOString()`). The zone used here is the same one sent as `timeZone`, so the server's TIME_NOT_ON_DATE check matches.
- **Default "today" (Adv M2, Adv m6):** the page passes `today = todayInZone(cookieTz)` and the zone it used. The form renders that value first, so server and client HTML match.
  - In an effect after hydration the form computes the device's local today. If it differs **and the form is still pristine**, it calls `resetDefaults({ ...defaults, date: localToday })` (§7.2: the defaults held in state and `form.reset` together, Adv N1). The corrected values become the new defaults and survive later renders, so the form stays clean and the unsaved-changes guard is not armed by a change the user never made.
  - The same effect sets `today` state, from which the date input's `min` and `max` are derived. So on a first visit in UTC+14 the picker allows today as soon as the page is interactive.
  - Computing it with a lazy `useState` initialiser instead would render a different value on the client than the server sent, which is a hydration mismatch.
- **Range:** today back to `today − 2 years`, inclusive. Feb 29 becomes Feb 28, matching the backend's `LocalDate.minusYears(2)` (`GameStartResolver`).
  - The range is recomputed at validation time, not at mount, so a form left open across midnight stays correct.
- **Time today:** a time on today must be at or before now. The server allows 60 s of clock skew.

**Inputs.** Native `<input type="date" min max>` and `<input type="time">` (departure D5). They give:

- the phone's own picker;
- typing on desktop;
- keyboard operation without a popover;
- a value already in the format the API wants.

**What the native inputs do not give, and how the form makes up for it (GL S7, X12).** The original design claimed more than the inputs do. iOS Safari's date wheel ignores `min` and `max`, and Chromium greys out-of-range days but does not announce them as unavailable. So L2 and X12 are met by validation and text, not by the picker:

- **The range in words.** The date field's `FieldDescription` reads "Between {min} and today.", with `{min}` formatted by `format.dateTime(…, { dateStyle: "medium" })`. It is tied to the input by `aria-describedby`, so every engine announces the range before a pick.
- **Validation on change.** The date and time checks run on change as well as on submit, so the L2 message ("Pick a date that has already happened." / "Pick a date within the last 2 years.") appears as soon as a wrong day is picked, also on iOS.
- **The zone in words.** The time field's description reads "In your time zone ({zone}).", with `{zone}` from `Intl.DateTimeFormat(locale, { timeZoneName: "long" })` for the zone that will be sent.
- **Today's upper bound.** When the date is today, the time input gets `max` = the current `HH:mm`.
- **Required.** The date input has `required` and `aria-required="true"`. With `noValidate` on the form, this only labels it as required.
- Testers are told (§16.2) that on iOS out-of-range days can be picked and are then refused with the L2 message. That is expected, not a bug.

**When the device's zone can't be used (Adv m5).** A browser can report `Etc/Unknown`, and the backend's tzdb can lack a zone the browser knows (B-9).

- Before submit, if the device zone fails the client's `isValidTimeZone`, or after the server returns INVALID_TIME_ZONE, the When section shows a native `<select>` labelled "Your time zone", listing `Intl.supportedValuesOf("timeZone")` plus "UTC". It is preselected with the cookie zone when that is valid, else "UTC". Its description reads "We couldn't use your device's time zone. Choose yours, then save again." The choice is stored in `values.timeZone`.
- The select is native because it is short-lived, keyboard and screen-reader friendly on every engine, and the list has about 400 entries.
- Entries are kept; focus goes to the select (§7.4).

The app's `Calendar` popover is the alternative to the native date input (§18).

---

## 6. Share links (`?t=`)

The backend implements option B of D-L13:

- `Game.shareToken` is returned while a LOGGED game is PUBLIC, to its members and to viewers who reached it by link, feed or a player's list.
- `game(id, token)` opens the game for anyone holding the token.
- Making the game PRIVATE replaces the token.

**Helpers** (`src/lib/game-links.ts`):

```ts
export const SHARE_TOKEN_PATTERN = /^[A-Za-z0-9_-]{22}$/;      // backend tokens are exactly 22 characters (Adv m9)
export function parseShareToken(raw: string | string[] | undefined): string | null
export function gameHref(game: { id: number | string; shareToken: string | null }): string
//   → `/game/${id}` or `/game/${id}?t=${encodeURIComponent(token)}`
```

**Where `gameHref` is used:**

- `game-card.tsx` (feed, profile, lists);
- the post-save redirect;
- Copy Link.

`notification-item.tsx` keeps `/game/{id}`. Its readers are members, who need no token.

**Copy Link** (`copy-game-link-button.tsx`):

- **Who sees it:** anyone viewing a game whose `shareToken != null`, members and link viewers alike. It is hidden when the token is null (backend follow-up).
- **Where it sits:** in `GameDetailActions`, as an outline button (`min-h-11 px-3`) with an `aria-hidden` `Link` icon, outside the menu so it is one tap.
- **What it does:** builds `url = new URL(getPathname({ href: gameHref(game), locale }), location.origin)` and writes it through `navigator.clipboard.writeText`.
  - Success: toast "Link copied".
  - **Failure, or no `navigator.clipboard` (GL M6):** opens `ShareLinkDialog`, a small `Dialog` titled "Share Link" with the description "Couldn't copy the link. Select it and copy it yourself." and a read-only `<Input>` holding the full URL, labelled "Link to this game". The input is focused and its text selected on open (`initialFocus` on it, `onFocus={(e) => e.currentTarget.select()}`). Nothing else times out, so the URL stays available as long as the user needs it. This matters most for members, who usually arrive from a notification link without `?t=`, so their address bar is not a share link.
- **After a visibility change:** the token can change through the subscription when PUBLIC becomes PRIVATE, so the reducer merges `shareToken` and the button disappears.
- **A replaced token in the address bar (Adv m4):** when a member makes the game PRIVATE and then PUBLIC again, the reducer merges the new `shareToken`. `GameDetailClient` then calls `router.replace(gameHref(game), { scroll: false })` if the current URL has a `t` parameter, so the address bar never keeps a dead link (Q1's reason).
- **Link viewers after a replacement:** link viewers do not subscribe (§9.3), so their page keeps the old token until a reload. When `loadGameMedia` returns no game for a link viewer, the media section shows "This link no longer works. Ask someone in the game for a new one." instead of failing silently.

**Landing after saving** goes to `gameHref({ id, shareToken })`. The address bar then holds a working share link (question Q1).

**Security:**

- The `game/[id]` metadata sets `referrer: "strict-origin-when-cross-origin"`. Links to YouTube and other sites from the media section then never carry `?t=` in `Referer`, whatever the browser's default.
- LOGGED games also get `robots: { index: false, follow: false }`.
- The token is never logged by the client.

---

## 7. The log flow

### 7.1 Layout

The flow is a single scrolling page with one `<section>` and one H2 per question, in the fixed order. The sections have no `aria-labelledby`, so the page does not gain seven region landmarks; the H2s give the structure (GL S13). The alternative, a stepper, is weighed in §18. Everything sits inside one `<form noValidate>`.

1. **What did you play?**
   - Sport: a `RadioGroup` of six cards, each with the sport icon (`aria-hidden`) and name, in `grid-cols-2 min-[360px]:grid-cols-3` (GL C17), each card at least 44 px tall. The group has `aria-required="true"`.
   - Format: a `RadioGroup` of two segment options, each at least 44 px tall. It is hidden for baseball, which has no formats.
   - Choosing a sport clears the format. The score is kept per shape and cleared only when the shape changes (§7.2, GL S5).
2. **When did you play?**
   - Date input, labelled "Date", with the range as its description (§5.3).
   - An **Add Time** text button (`min-h-11 px-3`). It reveals "Time (optional)" with the zone as its description, and becomes **Remove Time**.
   - Focus moves to the time input only when the user pressed Add Time, which is an explicit action, so X15 is respected.
   - The time-zone select appears here only when the device's zone can't be used (§5.3).
3. **Who played?** In DOM and visual order: Side 1, **Swap Sides**, Side 2, then the "I didn't play in this game" row (GL S3). Tab order is reading order.
   - Each `SideEditor` is a `FieldSet` with the `FieldLegend` "Side 1" or "Side 2", or "Side 1: {team name}" when a name is set, kept current. The fields inside keep their short visible labels ("Team name", "Add Players"); the legend names them in context, so a screen-reader user moving by form field hears which side.
   - Each side has a team-name input (team formats only, prefilled "Team 1" or "Team 2", `name="side-1-name"`, `autoComplete="off"`, `enterKeyHint="next"`).
   - A player list of `PlayerChip`s: each shows an avatar or guest mark (`aria-hidden`), the name with `min-w-0 break-words line-clamp-2` (GL S12), a "Guest" badge when it is a guest, and a "Remove {name}" icon button (`size="icon" min-h-11 min-w-11`). The logger's own chip, "You", has **no** remove button: the "I didn't play in this game" checkbox does that job (GL C5).
   - One `PlayerSearch`, labelled "Add Players", hidden when the side is full (singles 1, doubles 2), with the guest hint (P5) as its description.
   - "I didn't play in this game" is a `FieldLabel` wrapping the `Checkbox` and the text, `min-h-11 items-center`, so the whole row is the target (GL M5).
4. **Final score.** The score fields for the sport (§7.5) and the **Skip, No Score** button (`min-h-11 px-3`). The section's H2 is "Final score" (requirements §16). Labels and order (GL S5):
   - totals: two inputs, each with a visible `FieldLabel` holding that side's name (team name, player name, or "Side 1");
   - sets: each set or game is a card, a `FieldSet` with the `FieldLegend` "Set 1" (or "Game 1"), holding the two sides' inputs labelled with the side names, so the accessible name is "Set 1, Dev Lee";
   - the tennis tiebreak input appears directly after the losing side's games input, labelled "{name} tiebreak points";
   - DOM order is tab order: side A, side B, then the tiebreak; **Remove Set n** (`size="icon" min-h-11 min-w-11`) ends the card; **Add Set** follows the last card.
5. **Caption (optional).** A `Textarea` (`name="caption"`) with the placeholder "e.g. Saturday run at the park…". From 900 characters a counter `{count, number}/{max, number}` appears. It is **not** a live region; it is tied to the textarea by `aria-describedby`, so it is read on focus. The announcer (below) speaks only when the count crosses 900, 990 and 1,000: "{remaining, plural, one {# character} other {# characters}} left." and "At the limit." (GL S11).
6. **Location (optional).** `LocationAutocomplete`, as in the create form.
7. **Who can see this game?** A `RadioGroup` with two options. Each description sits outside its label and is tied to its radio by `aria-describedby`, so each radio's name stays short (GL C10). The default is "Anyone with the link".
8. **Save bar.** A `sticky bottom-0` bar, `data-slot="save-bar"`, with `pb-[max(--spacing(3),env(safe-area-inset-bottom))]` and a top border, holding **Save Game** (`h-11 w-full`).
   - The mobile tab bar and the FAB are hidden on this route (§2), so nothing is drawn over the bar.
   - One rule in `globals.css`, `html:has([data-slot="save-bar"]) { scroll-padding-bottom: calc(--spacing(20) + env(safe-area-inset-bottom)); }`, keeps every focused field, `scrollIntoView` and the focus-first-error scroll clear of the bar. It replaces the per-field `scroll-mb-24` (GL M1). `:has` works in all three engines.
   - The viewport is not changed to `interactive-widget=resizes-content`, so the bar stays behind the keyboard rather than covering the field (X1).
   - `env(safe-area-inset-bottom)` is 0 until the app sets `viewport-fit=cover`; that is an app-wide change listed in §24 (GL C7).

**Enter never submits a half-entered game (Adv M6, GL S17).** HTML submits a form when Enter is pressed in a text input, and a phone's Go key does the same.

- The `<form>` has an `onKeyDown` handler: when `event.key === "Enter"` and the target is an `<input>` whose type is not `submit`, `button`, `checkbox` or `radio`, it calls `event.preventDefault()`. Textareas keep their new lines, and Enter on the Save button still submits.
- The handler runs in the bubble phase, after the combobox's own Enter handling, so Enter still picks a highlighted person (§8.1).
- Text inputs use `enterKeyHint="next"`; the search uses `enterKeyHint="enter"`.
- Save Game stays `type="submit"`, so clicking it and pressing Enter or Space on it submit.

**Announcements (GL S2).** `useAnnouncer()` renders one visually hidden `<div role="status" aria-live="polite" aria-atomic="true">` per form (log form, Add Players dialog) and returns `announce(text)`. It speaks, without moving focus:

- "{name} added to {side}." and "{name} removed from {side}.";
- "Sides swapped.";
- "You were added back to {side}.";
- "Score cleared because the sport changed." (§7.2);
- errors caused by an action elsewhere: "This side has too many players. Remove one to continue." after a format change, and `noRoomForYou`;
- the caption thresholds above.

`{side}` is the team name when one is set, else "Side 1" or "Side 2".

On mount, focus goes to the page H1 (`tabIndex={-1}`), never to a field (X6, X15).

### 7.2 State management

- **Form state:** TanStack `useForm<LogGameFormValues>({ defaultValues: defaults, … })`, where `const [defaults, setDefaults] = useState(() => initialDefaults(props))`. The defaults live in state, never inline (Adv N1, below).
  - Defaults: sport and format from the prefill or null; `date = today`; `timeZone = null`; `sides = [{ name: "Team 1", players: [self] }, { name: "Team 2", players: [] }]`; PUBLIC.
  - Validators (GL S4, GL C19):
    - `onSubmit` runs the full schema.
    - Date and time also validate `onChange` (§5.3).
    - Names validate `onBlur`, **only when that field is dirty**, so tabbing past an empty revealed field shows nothing.
    - After the first failed submit (`form.state.submissionAttempts > 0`), every field also validates `onChange`, so an error clears as soon as it is fixed.
  - Side and player arrays use `form.Field` with `mode="array"` and `pushValue`/`removeValue`.
- **`requestId`:** `const [requestId, setRequestId] = useState(() => newRequestId())`. `setRequestId` is used only when a draft is restored (§7.6).
  - `newRequestId()` uses `crypto.randomUUID()` when present. Otherwise it builds a version 4 UUID from `crypto.getRandomValues`. `randomUUID` exists only in secure contexts, and a phone testing over a LAN IP is not one.
  - It lives outside the form values, so resetting fields never changes it.
- **Server errors:** `serverErrors: MappedLogError[]` lives in `useState`.
  - It is cleared for one target when that target's value changes (`listeners.onChange` on the relevant fields).
  - It is cleared entirely on the next submit.
- **Double submit:** `submittingRef` (a ref, so a second tap in the same frame is refused) plus `useTransition`'s `isPending` for the UI. A `savedRef` is set on success and never reset.
- **Dirty state (Adv M2).** The form root does not re-render on value changes, so reading `form.state` in render would never arm the guard. The root subscribes to one derived boolean:
  - `const dirty = useStore(form.store, (s) => !sameLogValues(s.values, defaults))`, where `defaults` is the state above and `sameLogValues` compares the two plain-data objects with `JSON.stringify` (the values hold only JSON data). It never reads `form.options.defaultValues`, which the next render overwrites.
  - It compares values, not TanStack's per-field `isDirty` (which never returns to false) or `isDefaultValue` (which covers only mounted fields, and the score fields unmount on Skip).
  - **Programmatic changes that are not the user's go through one helper,** `resetDefaults(next)`, which calls `setDefaults(next)` and `form.reset(next)` together: the local-date correction (§5.3) and a draft restore (§7.6), and any value the form ever sets by itself. Neither arms the guard; the next user edit does. `form.reset` alone is never called with values.
  - **Why both (Adv N1, verified in TanStack Form 1.28.0).** `useForm` calls `formApi.update(opts)` in a layout effect after **every** render, with no dependency list (`@tanstack/react-form/dist/esm/useForm.js:58-60`). `update` replaces `this.options` with the props, which drops the defaults `reset` installed (`@tanstack/form-core/dist/esm/FormApi.js:96` against `:128-132`). If the props' `defaultValues` then differ, by deep compare, from the ones `reset` installed, and the form is untouched (which `reset` guarantees by clearing field meta), it writes the props' defaults back into the values (`:100, :110-111`). So `form.reset(draft.values)` alone shows the draft for one render, and the next render (from `setRequestId`, or the `dirty` flip) puts the page's defaults back; the form is then clean, and the draft would be deleted as "clean". With the defaults in state, the props and the installed defaults are deep-equal, so `update` does nothing. The library offers no option that makes reset defaults survive a render (`reset`'s only option, `keepDefaultValues`, does the opposite), so this is the supported way.
- **Unsaved changes:** `useUnsavedChangesGuard({ dirty: dirty && !savedRef.current, formRef })` (§11).
- **While saving (GL S6):** the `<form>` gets `aria-busy="true"`. Text and number inputs become `readOnly`; radios, the checkbox, the search and the Add and Remove buttons are `disabled` with `focusableWhenDisabled`, so focus is never dropped. Nothing can change between the request and its answer, so no edit is silently lost on success.
- **Score fields:** both components are imported statically (Adv m10).

**Format change rules.** Entries are never dropped silently.

- **Singles to doubles:** players kept.
- **Doubles to singles:** a side with 2 players shows "This side has too many players. Remove one to continue." until the user removes one. The announcer speaks it once.
- **Team to singles or doubles:** side names are kept in state but not shown or sent.
- **Team to doubles with 3 or more players on a side:** the same error.

**Sport change and the score (GL S5).** Arrowing through the sport radios changes the value at each step, so a score must not be wiped on the way.

- `score` is stored per shape: `scoreByShape: { totals: LogScoreValue | null; sets: LogScoreValue | null }`, and `score` is the entry for the current sport's shape.
- Moving between sports of the same shape keeps it. Moving to the other shape shows that shape's own (possibly empty) entry, and the first shape's entry is still there if the user moves back.
- Only at submit is the entry of the current shape used. If the user's last change of sport hid a non-empty score of the other shape, the announcer says "Score cleared because the sport changed." once.

**Swap Sides** swaps the whole `sides` tuple (names and players) and the score columns. The logger moves with their side. Focus stays on the button; the announcer says "Sides swapped."

**"I didn't play in this game" (P2):**

- Checking it removes the `self` entry wherever it is.
- Unchecking it puts "You" back at the end of Side 1. If Side 1 is full, it goes on Side 2, and the announcer says where. If both are full, the checkbox shows the error "Remove a player to make room for yourself." and stays checked.

### 7.3 The `logGame` server action (`src/app/[locale]/game/log-actions.ts`)

```ts
"use server";
export async function logGame(raw: unknown): Promise<LogGameActionResult>
```

**Step by step:**

1. **Check the session.** `auth.api.getSession({ headers: await headers() })`. With no user, return `{ success: false, failure: { kind: "unauthorized" } }`.
2. **Validate.** `const input = logGameWireSchema.parse(raw)`. A failure returns `badRequest`. Every object in the schema is a strict `z.object` (unknown keys stripped), never `.passthrough()`, `looseObject` or `z.record` (Adv m1). The schema checks:
   - `requestId` is a UUID;
   - `sport` is `z.enum(SportType)`;
   - `format` is in `getFormats(sport)` or null for baseball;
   - `bestOf` is 3 or 5 for tennis and pickleball, 5 for volleyball, null for the others;
   - `date` matches `^\d{4}-\d{2}-\d{2}$`;
   - `at` is an ISO instant or null;
   - `timeZone` is 1–64 characters;
   - there are exactly 2 sides;
   - each side has ≤ 50 players;
   - each `userId` is a positive integer;
   - `newGuestName` and side `name` are 1–50 characters after trimming;
   - each `score` matches `participantMetadataInputSchema(sport)` from `src/lib/score/score-wire-schema.ts`: exactly one key, the sport's, holding only that sport's fields as non-negative integers (and `tiebreakPoints` nullable);
   - `description` is ≤ 1000 characters;
   - `visibility` is PUBLIC or PRIVATE;
   - `timeZone` passes the server's `isValidTimeZone` (§5.2). A value the Next server's runtime doesn't know (its ICU and tzdata can be older than the browser's) is refused here, before sending, as its own failure `{ kind: "invalidTimeZone" }`, not as `badRequest`, so the form shows the zone select instead of a "Try again" that can never succeed (Adv N4). The action checks the zone after the rest of the schema has passed, so the two failures never mix;
   - location matches the existing `locationSchema`.
3. **Build the mutation** (below). The builder copies each field by name into a new object; it never spreads an object received from the client.
4. **Send it,** recording `sentAt = Date.now()` just before `authMutate`.
5. **Map the result** (§7.4).
6. **On success,** `revalidatePath("/[locale]/games", "page")` and `revalidatePath("/[locale]/user/[username]", "page")`, then return `{ success: true, gameId, shareToken, savedEarlier }`, where `savedEarlier = Date.parse(game.recording.recordedAt) < sentAt − 2000` (§7.6).
7. **On anything thrown** (fetch failure, non-2xx, JSON), log with `console.error("Failed to log game:", error)` and return `{ kind: "unexpected" }`.

**Security note.** `EnumType(value)` is written into the query as raw text, and `json-to-graphql-query` writes **object keys** raw too (`jsonToGraphQLQuery.js:30-31`). A crafted `format` such as `SINGLES } … {`, or a crafted key inside a score object, would otherwise inject GraphQL. So every new or changed action in W2a:

- limits every value that becomes an `EnumType` to its enum list;
- parses its input with a strict schema and builds the query from the parsed fields by name, never spreading a client object into `__args`;
- derives the caller's identity on the server (`removeMe`, §8.3).

The injected operation would run with the caller's own token, so this is hygiene rather than privilege escalation, but the skill's `server-auth-actions` rule asks for it. Strings are JSON-escaped, so names and captions are safe. The same problem in existing actions (`createGame`, `updateGame`, `loadMoreGames`, `updateGameParticipant`) is **not** fixed inside W2a, even where W2a touches those actions for other reasons (`createGame` moves its metadata builder out, `updateGame` gains an error selection). It is listed in §24 for its own small pull request. The shared `buildSportMetadataInput` trusts its caller; `logGame` calls it only with parsed values.

**The mutation object.** `buildLogGameMutation(input)` lives in `src/lib/log-game/build-log-game-input.ts`. It is pure and unit-tested.

```ts
import { EnumType } from "json-to-graphql-query";
import { errorFragment, invalidInputErrorFragment } from "@/lib/graphql-fragments";
import { buildSportMetadataInput } from "@/lib/game-metadata-input";

export function buildLogGameMutation(input: LogGameActionInput) {
  return {
    logGame: {
      __args: {
        input: {
          requestId: input.requestId,
          sport: buildSportMetadataInput(input.sport, {          // → { tennis: { format: new EnumType("SINGLES"), bestOf: 5 } }
            format: input.format ?? undefined,
            bestOf: input.bestOf ?? undefined,
          }),
          start: {
            date: input.start.date,                              // "2026-12-09"
            ...(input.start.at ? { at: input.start.at } : {}),   // "2026-12-09T23:30:00.000Z"
            timeZone: input.start.timeZone,                      // "America/Chicago"
          },
          sides: input.sides.map((side) => ({
            ...(side.name !== null ? { name: side.name } : {}),
            players: side.players,                               // [{ userId: 12 }, { newGuestName: "Jamie" }]
            ...(side.score ? { score: side.score } : {}),        // { tennis: { setsWon: 2, sets: [{ gamesWon: 6 }, …] } }
          })),
          ...(input.description ? { description: input.description } : {}),
          ...(input.location ? { location: toLocationInput(input.location) } : {}),
          visibility: new EnumType(input.visibility),
        },
      },
      __typename: true,
      __on: [
        { __typeName: "LogGameResponse", game: { id: true, shareToken: true, recording: { recordedAt: true } } },
        errorFragment,                                           // ... on Error { message }  (covers InvalidSportConfigError)
        invalidInputErrorFragment,                               // ... on InvalidInputError { field code }
        { __typeName: "UserNotFoundError", userId: true },
        { __typeName: "PlayerNotAddableError", userIds: true },
        { __typeName: "RateLimitedError", retryAfterSeconds: true },
        { __typeName: "InvalidSportConfigError", message: true },
      ],
    },
  };
}
```

All six `LogGameResult` members are selected (`LogGameResult = LogGameResponse | InvalidInputError | InvalidSportConfigError | UserNotFoundError | PlayerNotAddableError | RateLimitedError`, `game.graphqls:1203`):

- `LogGameResponse`, `InvalidInputError`, `UserNotFoundError`, `PlayerNotAddableError` and `RateLimitedError` each by name.
- `InvalidSportConfigError` by name, and its `message` through `errorFragment`.
- The list is written for this union only and lives beside the builder (Adv C1). No two members select the same response name with different types (`userId: ID!` and `userIds: [ID!]!` differ by name; every `message` is `String!`).
- `log-actions.test.ts` checks the built mutation with `validateOperation("mutation", …)` against the schema, besides the string snapshot.

`buildSportMetadataInput(sport, options)` is extracted from `createGame`'s 60 lines of `if (... !== undefined)`, so both callers share it.

**Where the side score comes from.** `ParticipantMetadataInput` is built by `src/lib/score/score-metadata.ts`:

- `toScoreInputs(sport, value): [ParticipantMetadataInput, ParticipantMetadataInput] | null`.
- It returns null when `scoreSkipped` is set or every score input is blank.
- Its output is the same shape the existing score forms build today, and those forms now import it.

**`bestOf`** (`src/lib/score/best-of.ts`) is always sent, as an explicit valid value, for the three set sports, and never asked (Adv M7, departure D4):

| Sport | Sent | Why |
|---|---|---|
| Tennis | 5 when 4 or 5 sets are entered, otherwise 3 (also when the score is skipped) | 3 is today's default in the score block. The SDL calls it "3 or 5". |
| Pickleball | 5 when 4 or 5 games are entered, otherwise 3 | 3 is the score block's fallback. |
| Volleyball | 5 | 5 is the score block's fallback, and the flow allows at most 5 sets. |
| Others | not sent | no best-of option |

**Why it must be explicit.** The original design said "null (server default 3)". There is no server default: the backend stores the value as given, the column has no default, and the tennis converter returns `0` for null (`TennisGameMetadataToTennisGameMetadataGraphQLDto.java`). The score block passes `tennisBestOf` straight to `TennisScoreForm`, whose schema is `.max(bestOf)`, so a null `bestOf` reads back as best of 0 and every set is refused. The backend never checks sets against `bestOf` (INVALID_SCORE means a sport mismatch only), so the real constraint is the client's score forms: an explicit value keeps the logged sets editable there. The value stays editable in Edit.

**Old games with a null `bestOf`** (planned tennis games created without the advanced option, and any game logged through the API without one): `game-score-block.tsx` treats `tennisBestOf < 1` as 3, and bounds every set-sport form by `Math.max(bestOf, existingSets.length)`, so a saved score with more sets than `bestOf` stays editable. This ships in W2a-1 and also fixes today's planned tennis games.

### 7.4 Error mapping (`src/lib/log-game/log-game-errors.ts`)

**How the mapping works:**

- `mapLogGameFailure(failure, ctx)` returns `MappedLogError[]`.
- `ctx` holds:
  - `playerKeyAt[side][index]`, recorded when the input was built, so a server path maps back to the chip the user sees;
  - `userIdToKeys`;
  - `nameOf(key)`;
  - the participation type.
- Each message is an i18n key.

The server's English `message` is shown only in two cases: `InvalidSportConfigError`, and an unknown code, as a fallback.

**Copy.** §14 is the source of truth for every string. The English in this section's tables is for reading; implementers copy from §14, which has the curly quotes and apostrophes (GL C14).

**Nothing is ever saved on any error.** The SDL says "All or nothing: on any error nothing is saved". Entries are never cleared on error.

| Result | Code / path | Target | Message (key → English) |
|---|---|---|---|
| `InvalidInputError` | `INVALID_TIME_ZONE` at `start.timeZone` | the time-zone select, shown now (§5.3) | `timeZone` → "We couldn't use your device's time zone. Choose yours, then save again." |
| action failure `invalidTimeZone` | (the Next server's own zone check, §7.3 step 2) | the time-zone select, shown now and focused, exactly as for `INVALID_TIME_ZONE` (Adv N4) | `timeZone` |
| | `DATE_IN_FUTURE` at `start.date` | date | `dateFuture` → "Pick a date that has already happened." |
| | `DATE_TOO_OLD` at `start.date` | date | `dateTooOld` → "Pick a date within the last 2 years." |
| | `TIME_NOT_ON_DATE` at `start.at` | time | `timeNotOnDate` → "Pick a time on {date}." |
| | `TIME_IN_FUTURE` at `start.at` | time | `timeFuture` → "Pick a time that has already passed." |
| | `SIDE_EMPTY` at `sides[i]` | side i | singles/doubles: `sideNeedsPlayer` → "Add a player to each side."; team: `sideEmpty` → "Give each side a name or add a player." |
| | `SIDE_SIZE` at `sides[i]` | side i | `sideSize` → "This side has too many players. Remove one to continue." |
| | `NAME_NOT_ALLOWED` at `sides[i].name` | form | `saveFailed`. The client never sends a name on a singles side, so this means a client bug, and it is logged. |
| | `NAME_BLANK` at `sides[i].name` | side-name i | `nameBlank` → "Enter a name." |
| | `NAME_BLANK` at `sides[i].players[j].newGuestName` | player (i, key) | `nameBlank` |
| | `DUPLICATE_PLAYER` at `sides[i].players[j].userId` or `.newGuestName` | player (i, key) | `duplicate` → "{name} is already in this game." |
| | `SCORE_INCOMPLETE` at `sides[k].score` | score | `scoreIncomplete` → "Enter a score for both sides, or skip the score." |
| | `INVALID_SCORE` at `sides[k].score` | score | `invalidScore` → "This score doesn't fit this sport's rules. Check each set and try again." |
| | `VISIBILITY_NOT_ALLOWED` at `visibility` | visibility | `visibility` → "This option isn't available for this game. Choose another." |
| | `DESCRIPTION_TOO_LONG` (not expected on `logGame`; shape rule is top-level) | caption | `captionTooLong` → "Use at most 1,000 characters." |
| | unknown code or path | form | server `message`, else `saveFailed` |
| `UserNotFoundError` | `userId` | every chip with that account | `accountMissing` → "This account no longer exists. Remove it and search again." |
| `PlayerNotAddableError` | `userIds[]` | each chip with those accounts | `notAddable` → "You can't add {name} to this game." (P12: no reason and no next step, on purpose) |
| `RateLimitedError` | `retryAfterSeconds` | form `Alert` | `rateLimited` → "You've logged a lot of games in the last hour. Try again in {minutes, plural, one {# minute} other {# minutes}}." (`minutes = ceil(s/60)`) |
| `InvalidSportConfigError` | — | form | server `message` (format options are not user-entered in W2a, so this is a bug signal), logged |
| unknown `__typename` (a union member added later) | — | form | `saveFailed`, logged; `errorFragment` still supplies a `message` for the log (Adv m5) |
| top-level `UNAUTHORIZED` | — | form, with **Sign In** (W2a-16) | `sessionEnded` → "We couldn't confirm you're signed in. Sign in again to save this game. Your entries will be kept." `getAuthHeaders` sends no token both when the refresh token expired and when Keycloak failed for a moment, so the copy does not claim the session ended (Adv m2). (§7.6) |
| top-level `BAD_REQUEST` | (shape rules: UUID, side count, 50 players, name 50, caption 1000) | form | `saveFailed` → "Couldn't save the game. Your entries are still here. Try again." The client schema enforces every one of these first, so this means a client bug, and it is logged. |
| top-level `FORBIDDEN` | (replay of a game the caller can no longer read, D5 step 2; so an earlier call with this id **did** save, Adv N2) | form `Alert`, focused | `savedNotReadable` → "This game was saved earlier, but you can no longer open it. Save again to log it as a new game." That `requestId` is never sent again: the form replaces it with `newRequestId()` (also in the draft) and clears `unknownOutcomeValues`, keeping the entries, so retrying cannot loop on FORBIDDEN and the next Save is a new game by the user's choice (§7.6). |
| top-level `INTERNAL_ERROR` / `NOT_FOUND` | — | form | `saveFailed`; the outcome counts as unknown (§7.6) |
| action threw on the client (offline, server down) | — | form | `saveFailed`; outcome unknown |
| action returned `unexpected` | — | form | `saveFailed`; outcome unknown |

**Field error wiring (GL M3).** `FieldError` in `ui/field.tsx` renders `role="alert"` and no `id`, so several errors after a failed submit would all speak at once, and `aria-describedby` would have nothing to point at.

- Every field error is `<FieldError id={`${fieldId}-error`} role={undefined}>`. `FieldError` spreads its props after the built-in `role`, so this removes the live role. The control gets `aria-invalid` and `aria-describedby="{fieldId}-description {fieldId}-error"` (only the ids that exist), and its `Field` gets `data-invalid`.
- **Player errors** render under their chip with an id; the chip's Remove button carries `aria-describedby` to it.
- **Side errors** render under the side's fieldset with an id; the side's search input (or, when the search is hidden, the first chip's Remove button) carries `aria-describedby` to it.
- **On a failed submit nothing is live.** Focus moves to the first invalid control, which reads its label, its invalid state and its error through `aria-describedby`.
- **The form `Alert`** (`variant="destructive"`, above the Save bar) keeps `role="alert"` only when the failure is form-level and focus goes to the `Alert` itself (`tabIndex={-1}`). When the first error is a field, a form-level message that accompanies it renders without a live role.
- **Errors caused by an action elsewhere** (a format change, "I didn't play") are spoken once through the announcer (§7.1).
- A Vitest case asserts that after a failed submit with three errors at most one element with `role="alert"` is in the document.

**Focus.** After a failed save, focus moves to the first error target in document order (X5, GL S4):

| Order | Target | Element that receives focus |
|---|---|---|
| 1 | sport | the checked sport radio, else the first one |
| 2 | date | the date input |
| 3 | time | the time input |
| 4 | time zone | the time-zone select |
| 5 | Side 1 name | the name input |
| 6 | a Side 1 player | that chip's Remove button (or the chip `<li>`, `tabIndex={-1}`, for the "You" chip) |
| 7 | Side 1 | its search input, or the first chip's Remove button when the search is hidden |
| 8–10 | Side 2 | as 5–7 |
| 11 | score | the first blank or invalid score input |
| 12 | caption | the textarea |
| 13 | visibility | the checked visibility radio |
| 14 | form | the form `Alert` (`tabIndex={-1}`) |

The focus moves inside `requestAnimationFrame`, so the error text is in the DOM when the control is announced.

The same ordering function serves client-side validation failures.

### 7.5 The Zod v4 schema (`src/lib/log-game/log-game-schema.ts`)

`createLogGameSchema(m: LogMessages, now: () => Date)` returns a `z.object` whose messages are already translated. `m` is built from `useTranslations("game.log.errors")`. `now` is injected so tests are deterministic.

```ts
const name50 = (m) => z.string().trim().min(1, { message: m.nameBlank }).max(50, { message: m.nameTooLong });

const logPlayerSchema = (m) => z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("self"), key: z.literal("self") }),
  z.object({ kind: z.literal("account"), key: z.string(), user: z.object({ id: z.number().int().positive() }).passthrough() }),
  z.object({ kind: z.literal("guest"), key: z.string(), name: name50(m) }),
]);

const sideSchema = (m) => z.object({
  name: z.string().max(50, { message: m.nameTooLong }),
  players: z.array(logPlayerSchema(m)).max(50, { message: m.sideSize }),
});

export const createLogGameSchema = (m, now) => z.object({
  sport: z.enum(SportType, { message: m.sportRequired }),
  format: z.enum(SportFormat).nullable(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { message: m.dateInvalid }),
  showTime: z.boolean(),
  time: z.string(),
  timeZone: z.string().nullable(),
  sides: z.tuple([sideSchema(m), sideSchema(m)]),
  scoreSkipped: z.boolean(),
  scoreByShape: z.object({ totals: logScoreSchema.nullable(), sets: logScoreSchema.nullable() }),
  description: z.string().max(1000, { message: m.captionTooLong }),
  location: locationSchema.nullable(),
  visibility: z.enum([GameVisibility.PUBLIC, GameVisibility.PRIVATE]),
}).superRefine((v, ctx) => {
  // 1. format required when getFormats(v.sport).length > 0          → path ["format"], m.formatRequired
  // 2. date: v.date > todayLocal(now())                              → ["date"], m.dateFuture
  //          v.date < minusYears(todayLocal(now()), 2)               → ["date"], m.dateTooOld
  // 3. time: showTime && !/^\d{2}:\d{2}$/                            → ["time"], m.timeInvalid
  //          showTime && date === today && localInstant > now()      → ["time"], m.timeFuture
  // 4. sides by participation (from v.format / baseball = TEAM):
  //      INDIVIDUAL: players.length === 0 → ["sides", i], m.sideNeedsPlayer; > 1 → m.sideSize
  //      TEAM cap 2 (tennis/pickleball DOUBLES): 0 → m.sideNeedsPlayer; > 2 → m.sideSize
  //      TEAM no cap: name.trim()==="" && players.length===0 → ["sides", i], m.sideEmpty
  //      TEAM: name !== "" && name.trim()==="" → ["sides", i, "name"], m.nameBlank
  // 5. duplicates: same account id twice anywhere → ["sides", i, "players", j], m.duplicate (second occurrence)
  // 6. score = v.scoreByShape[shapeOf(v.sport)], unless skipped or all blank: run scoreSchemaFor(v.sport, 5) from
  //      src/lib/score/score-schemas.ts; one side blank, other filled → ["score"], m.scoreIncomplete; rule failures → ["score", ...]
  // 7. timeZone, when set: isValidTimeZone(v.timeZone)                → ["timeZone"], m.timeZone
});
```

The score rules (step 6) join the schema in W2a-17. Until then the form has no score section and always sends no score.

A **draft schema**, `logGameDraftValuesSchema`, is the same object without the `superRefine`: a restored draft is checked for shape only, so a date that has gone out of range since is restored and then flagged by the normal validation (§7.6).

**Per-sport score rules.** `src/lib/score/score-schemas.ts` holds the rules moved out of the six score forms, unchanged in behaviour (L5). The factories take the messages as arguments.

- Totals sports: whole numbers ≥ 0.
- Tennis:
  - each set 0–7 games;
  - a tiebreak only on 7–6, and only for the side that lost the set;
  - 1 to 5 sets in the log flow, 1 to `bestOf` in the edit forms.
- Pickleball and volleyball: points ≥ 0 per game or set, 1–5.

The two forms convert blank strings differently:

- **Log flow:** converts with `z.coerce.number()` only when not blank.
- **Edit forms:** keep their number state.

### 7.6 Saving, idempotency and double submit

1. **Save Game** is clicked. If `submittingRef.current || savedRef.current`, the click does nothing. Otherwise `submittingRef.current = true` and the button shows a `Loader2` (`animate-spin motion-reduce:animate-none`, `aria-hidden`) and "Saving…", with `disabled` plus `focusableWhenDisabled` (Base UI then sets `aria-disabled` and keeps focus on the button, GL S6). The form becomes read-only (§7.2).
   - A pending button keeps its width; the label changes, not the layout.
2. **Client validation.** On failure, the errors are shown, focus moves to the first one, and `submittingRef` is reset.
3. **Build the input.** `buildLogGameActionInput(values, { requestId, currentUserId, timeZone })` returns `{ input, playerKeyAt }`.
   - `self` becomes `{ userId: currentUser.id }`.
   - Guest names are trimmed.
   - Team names are sent trimmed, or as null when blank. Singles sends no name.
4. **Call the action.** `startTransition(async () => { const r = await logGame(input) … })`, wrapped in `try/catch`. A thrown error is a network failure.
5. **On success** (and not the "saved earlier" case below):
   - set `savedRef`;
   - clear the draft (§7.6 below);
   - `await guard.release()`, which turns the guard off and drops its history entry if it pushed one (§11);
   - `toast.add({ title: t("game.log.saved"), type: "success" })` ("Game saved", announced by the toast region without moving focus, X14);
   - `router.replace(gameHref({ id, shareToken }))`.
   - Because the guard's entry was dropped first, `replace` replaces the form's own entry, so Back never returns to a submitted form (Adv M3). The button stays "Saving…" until the page unmounts.
6. **On failure:** map the errors, show them, focus the first, and reset `submittingRef`. **The `requestId` is kept.**

**What a repeat with the same `requestId` returns (Adv M9).** The SDL says: "A UUID the client generates and keeps for the life of the form. A retry with the same value returns the game the first call saved." The backend looks the id up per recorder **before** validation and the rate limit (`plan-B2a-1.md` D5 step 2), and returns `LogGameResponse { game }`. That type has no field saying whether this call saved the game or replayed an earlier save, so **the client cannot read a replay from the response**. What it can rely on:

- A **union error** proves that no earlier call with this id saved a game: union errors come from the service, after the replay lookup, and a saved game would have been replayed instead.
- A top-level **`UNAUTHORIZED`** or **`BAD_REQUEST`** proves **nothing** about an earlier save: `@PreAuthorize` and Bean Validation on the controller argument refuse the call before the service, and so before the replay lookup, runs (`plan-B2a-1.md:232, :46`; Adv N2). The action's own `unauthorized`, `badRequest` and `invalidTimeZone` failures are refused before sending, so they prove nothing either.
- A top-level **`FORBIDDEN`** proves the **opposite**: it comes from the replay path, when a game saved under this id exists but the caller can no longer read it (`plan-B2a-1.md:613-614`). It gets its own message and a new id (§7.4).
- A **success** returns the game saved under this id, by this call or an earlier one.
- `savedEarlier` (§7.3 step 6) compares the game's `recording.recordedAt` (the backend's clock at the first save) with the moment the action sent this request (the Next server's clock), with 2 s of margin. Both clocks are servers' clocks, and a replay after an unknown outcome follows the first attempt by the time the user took to read the error and edit, so the comparison is reliable in practice. It is still an inference; B-11 (§19) asks the backend for an exact `replayed` flag, and the client switches to it when it exists.

**Unknown outcomes** (ship in W2a-15, after the route, Adv N8). The outcome is unknown when the action call throws on the client, or the action returns `unexpected` (fetch failure, non-2xx, unreadable JSON, top-level `INTERNAL_ERROR`). Then:

- The form shows `saveFailed` ("Couldn't save the game. Your entries are still here. Try again.", requirements §14), keeps the `requestId`, and records `unknownOutcomeValues = structuredClone(values)` in state and in the draft.
- **Retry without edits:** the same id is sent with the same entries. Either the first call saved and this returns it, or this call saves it. Both are what the user entered; the user lands on the game as in step 5.
- **Edits, then Save:** the same id is sent with the **edited** entries.
  - A **union error** proves the earlier call saved nothing: `unknownOutcomeValues` is cleared and the errors are shown as usual.
  - **`unauthorized`, `badRequest` or `invalidTimeZone`** (from the action or the backend): the errors are shown as usual, but `unknownOutcomeValues` is **kept** (in state and in the draft), because the earlier save may still have gone through. After Sign In and restore, a replay with `savedEarlier` still finds the snapshot and shows `SavedEarlierAlert` instead of landing as if the edits were saved (Adv N2).
  - **`forbidden`:** the earlier call did save. The form shows `savedNotReadable`, replaces the id and clears the snapshot (§7.4), so it never retries into FORBIDDEN again.
  - A success with `savedEarlier === false`: this call saved the edited entries. Normal landing.
  - A success with `savedEarlier === true` and current values equal to `unknownOutcomeValues`: normal landing.
  - A success with `savedEarlier === true` and values that differ: **the earlier version is the saved one.** The form does not navigate. It sets `savedRef`, clears the draft, and shows `SavedEarlierAlert` above the Save bar, focused (`tabIndex={-1}`, `role="alert"`): title "This game was already saved", text "Your earlier save went through before your last changes, so those changes aren't in it. Open the game to check it and fix what's different." The Save bar's button is replaced by **Open Saved Game**, a `Link` to `gameHref(...)` that releases the guard before navigating. The entries stay on screen, so the user can compare before leaving. On the game page the organizer can add players, add a missing score, change the caption, location and visibility, and remove people; changing the date, sides or an existing score's details waits for W2c.
- **Two tabs.** Each tab's form creates its own `requestId`, so the same game logged in two tabs is saved **twice**. The unique index does not catch it, because the ids differ. This is accepted, like the other duplicates in requirements §18 ("two friends logging the same game"); the second tab's user lands on their own copy and can delete it.
- **A double tap in one tab** is stopped by `submittingRef`; if two calls ever did go out, they carry the same id, and the backend's unique index makes the second return the first game.
- **A new form is a new id.** A remounted form (navigating back to `/game/log`) creates a new id, so two different games never share one, unless a draft restores the earlier id on purpose (below).
  - The id is created on the client, never passed from the server. Next's router cache could otherwise replay an old server-rendered id on Back and attach a second game to the first one's id.

The remaining trade-off, keeping the id after edits (never two games, but the user may have to fix the saved game) against a new id after edits (the edits are always saved, but possibly as a second game with a second round of "added you" notifications), is owner question Q8.

**Drafts (`src/lib/game-draft.ts`, Adv m2, Adv M3).** A draft is the form's entries kept in `sessionStorage` (per tab), so nothing the user typed is lost to an expired session, a reload, or a Back the guard could not stop.

- **Key and shape:** key `playground:game-draft:log` (W3's record mode will use `playground:game-draft:record:{gameId}`, so it never restores into the log form). Value `{ v: 1, userId, mode: "log", gameId: null, savedAt, values, requestId, unknownOutcomeValues }`.
- **When it is written:** debounced 500 ms after each change while the form is dirty; removed when the form becomes clean again. Also written at once on `unauthorized`.
- **When it is used:**
  - With `?restore=1` (the return from Sign In), the form restores it at once.
  - Without it, if a draft exists, the form shows an inline `Alert role="status"` at the top: "You have an unsaved game from {time}." with **Restore It** and **Discard It** (`min-h-11`). Nothing is restored until the user chooses.
  - Restoring calls `resetDefaults(draft.values)` (§7.2: `setDefaults` and `form.reset` together, so the restored entries survive the next render and the form is not dirty until the next edit, Adv M2, Adv N1), `setRequestId(draft.requestId)`, and restores `unknownOutcomeValues`. Restoring the id means a save that went through before the reload is replayed, not duplicated.
  - After a `?restore=1` restore, `router.replace("/game/log")` drops the parameter, so a reload does not restore twice. This runs before the user has typed, so the guard has pushed no history entry yet (§11).
- **Checks before use:** `v === 1`; `userId` equals the signed-in user's id (otherwise the draft is removed, never shown: a draft is bound to the account that wrote it); `mode` and `gameId` match; `savedAt` within 24 h; `values` parse with `logGameDraftValuesSchema` (§7.5). A draft that fails any check is removed.
- **When it is cleared:** on a successful save (including the "saved earlier" case), on Discard (dialog or Discard It), on sign-out (`clearGameDrafts()` in `user-avatar-menu.tsx` and `auth-button.tsx` removes every `playground:game-draft:*` key), and when any check fails.
- Nothing else is stored (no tokens).

**Session ended (`unauthorized`).**

- The form writes the draft at once.
- It shows the form `Alert` (focused) with a **Sign In** button (`min-h-11`). Sign In first disarms the guard, so the browser's "Leave site?" prompt does not appear on top of the action the user chose (GL S9 item 3), then calls `signIn.oauth2({ providerId: "keycloak", callbackURL: "/{locale}/game/log?restore=1" })`, the same call as `auth-button.tsx`.
- Until W2a-16 ships the draft and Sign In, the `Alert` shows the message without the button; the entries stay on screen.

### 7.7 Sides and formats per sport

The participation rule comes from the SDL and the backend, which win over the client's `SportFormatConfig.maxTeamSize`. Departure D1 explains why.

| Sport | Formats | Side holds | Name | Players |
|---|---|---|---|---|
| Tennis, Pickleball | SINGLES | exactly 1 (account or guest) | none | 1 |
| Tennis, Pickleball | DOUBLES | 1–2, guests counted (DC14) | optional | 1–2 |
| Basketball | FIVE_ON_FIVE, THREE_ON_THREE | name and/or players | optional, prefilled "Team n" | 0–50 |
| Football | FLAG_FOOTBALL, AMERICAN_FOOTBALL | same | same | 0–50 |
| Volleyball | INDOOR, BEACH | same | same | 0–50 |
| Baseball | none | same | same | 0–50 |

**Where the limits live.** `LOG_SIDE_MAX_PLAYERS = 50` and `LOG_NAME_MAX_LENGTH = 50` go in `src/lib/constants.ts`, together with a `getLogSideRule(sport, format)` helper that returns `{ kind: "single" } | { kind: "capped"; max: 2 } | { kind: "team"; max: 50 }`.

**Unchanged.** The existing `SportFormatConfig` stays as it is for planned games.

### 7.8 People search and guests

`PlayerSearch` is shared with Add Players (§8.1).

- **Order of results (§5.2):**
  - accounts first, sorted within each page so that `viewerFollowsUser || userFollowsViewer` comes first, stable after that;
  - the last option is always **Add "{typed}" as a guest** when guests are allowed and the trimmed text is 1–50 characters.
  - Above 50 characters, the guest option is disabled and reads "Shorten the name to 50 characters or fewer." (X13, GL S15).
- **Exclusions:** the caller (the server already excludes them) and every account already on either side (P13).
- **Blocked people** never appear (the server excludes them both ways). The add-time error is the P12 fallback.
- **P5 hint.** "Use a first name or nickname. Anyone who can see this game will see it." is the description of the search field.

**W2b attaches here:**

- earlier guests ("Guest · {n} games", P6) as a group above the guest option, from `me.guests(search)`;
- `LogPlayer.guest.guestId` becomes `{ guestId }` in `buildLogGameActionInput`;
- the P9 claim hint after the first guest added in the session.

### 7.9 Attach points for W3 ("Record the Result")

`LogGameForm` takes these props:

- `mode: "log" | "record"`;
- `initialValues?: Partial<LogGameFormValues>`;
- `existingGame?: { id: number; pendingInvitationCount: number; selfRemovedUserIds: number[] }`.

In record mode:

- the visibility section is hidden (D14);
- the Save label changes;
- the action is a sibling `recordGameResult` in `log-actions.ts` that reuses the side and score builders;
- `PlayerSearch` gets `selfRemovedUserIds` and shows the P14 label.

None of this is built in W2a. The props are added only when W3 needs them; they are named here so nothing gets renamed later. The draft key is already separated by mode and game (§7.6), so record mode never restores a log draft.

### 7.10 Focus when the focused control disappears (GL M4)

When the element that has focus is removed, focus falls to `<body>` and a keyboard or screen-reader user is sent back to the top of a long page. Every such case in W2a has a named target. Dialogs whose opener may be gone use Base UI's `finalFocus` with the target below.

| Case | Focus goes to |
|---|---|
| A pick fills the side and the search is hidden (log flow, Add Players dialog) | the new chip's Remove button |
| A chip is removed | the next chip's Remove button, else the previous chip's, else that side's search input |
| **Skip, No Score** | the **Add Score** button that replaces the fields |
| **Add Score** in the flow | the first score input |
| **Remove Set/Game n** | Set/Game n−1's first input, else **Add Set/Game** |
| **Remove Me**, owner or editor (page refreshes, the row is gone) | the participants section heading (`tabIndex={-1}`) |
| **Remove Me**, navigating away | the new page's H1, as every navigation |
| Organizer removal (§8.4) | the participants section heading |
| Add Players dialog closes after filling a capped side (the opener is hidden) | the team card's heading (`tabIndex={-1}`), or the participants heading for singles |
| Add Score saved on the game page ("Add Score" is replaced by the score) | the score block's edit (pencil) button when it renders, else the score block heading (`tabIndex={-1}`) |
| Discard dialog closes with Keep Editing | the element that had focus before the dialog opened, else the H1 |

Vitest cases cover the full-singles pick and the chip removal: after each, `document.activeElement` is not `document.body`.

---

## 8. Participants on recorded games

### 8.1 `PlayerSearch` (`src/components/game/player-search.tsx`)

```ts
interface PlayerSearchProps {
  id: string;
  label: string;                         // visible "Add Players"
  description?: string;                  // P5 hint (log flow)
  excludedUserIds: ReadonlySet<number>;
  selfRemovedUserIds?: ReadonlySet<number>;
  allowGuests: boolean;
  disabled?: boolean;
  errorId?: string;                      // aria-describedby target for side errors
  onPickAccount: (user: UserRef) => void;
  onPickGuest?: (name: string) => void;
}
```

**Building blocks:** the `@/components/ui/combobox` pieces `Combobox`, `ComboboxInput`, `ComboboxContent`, `ComboboxList`, `ComboboxItem` and `ComboboxGroup`, plus a new `ComboboxStatus` export added to `ui/combobox.tsx` (a thin wrapper over Base UI's `Combobox.Status`, which the shadcn wrapper does not export). This is BaseUI's combobox: ARIA 1.2 combobox, arrow keys, Enter and Escape (X4).

**Behaviour:**

- `filter={null}`, because the results are already filtered on the server.
- `value` is always null: picking an item calls back and clears the input.
- `autoHighlight` on the root, so the first option is active as soon as options exist. Accounts come first, so the guest option is reached with the arrow keys or is the only option (Adv M6, GL S17).
- `<ComboboxInput showTrigger={false} />`: the default chevron is an unlabelled 24 px button that opens an empty list (GL S17).
- **Enter (Adv M6, GL S17):**
  - with an option highlighted, Base UI picks it;
  - while a search request is in flight, the input's `onKeyDown` calls `preventDefault()` and does nothing else, so a guest is never added by accident before account results arrive;
  - with nothing to pick (empty input), `preventDefault()` and nothing else.
  - The form's own Enter handler (§7.1) is a second guard; Enter in the search never submits the form.
- **Input attributes:**
  - `autoComplete="off"`, `autoCapitalize="words"`, `autoCorrect="off"`, `spellCheck={false}`, `enterKeyHint="enter"`;
  - `autoCapitalize="words"` capitalises guest names as typed. Account search is a `pg_trgm` similarity match, which ignores case, so "Dev" still finds `@dev`, and no username is ever changed (GL C3, departure D18);
  - `name="player-search"`, never `name`/`email`, so browsers don't offer contacts or saved passwords (X3).
- **Search request:**
  - 250 ms debounce;
  - accounts are searched from 2 characters (the server uses a trigram match);
  - a stale response is dropped through an `AbortController` per request.
- **Status line (GL S1).** A listbox may hold only options and groups, and `ComboboxEmpty` never shows while the guest option is an item, so the status is a `ComboboxStatus` (`role="status" aria-live="polite" aria-atomic`) inside `ComboboxContent` and outside `ComboboxList`. It is set only when the state settles (after the debounce and the response), so "Searching…" is not spoken on every keystroke:
  - one character typed: "Type 2 or more letters to search people.";
  - in flight: "Searching…";
  - results: "{count, plural, one {# person} other {# people}} found";
  - none: "No people found. You can add “{name}” as a guest." (or "No people found." where guests are not allowed);
  - error: "Couldn't search. Try again, or add “{name}” as a guest." (or "Couldn't search. Try again.").
- **P14:** a result whose id is in `selfRemovedUserIds` is a disabled item, with the visible secondary text "{name} removed themselves from this game." Base UI keeps disabled items reachable by the arrow keys, so it is announced through `aria-disabled` and the text.
- **Items:** each is ≥ 44 px tall with a visible `focus-visible` and highlighted style (X16). Each shows an avatar (`aria-hidden`, so the initials are not read, GL C4), the display name and `@username`, with `min-w-0 break-words line-clamp-2` (GL S12).
- **After a pick:** the input clears and the popup closes; the announcer says "{name} added to {side}." (§7.1). When the pick fills the side and the search is hidden, focus moves as §7.10 says.
- **Initial focus in a dialog (GL C11):** in `AddPlayersDialog` on `(pointer: coarse)`, the dialog's `initialFocus` is its title (`tabIndex={-1}`), so the phone keyboard does not rise by itself (X15). On fine pointers the search is focused.

**Why a Route Handler, not a server action.** The search calls `GET /api/users/search?q=…&first=10`, served by `src/app/api/users/search/route.ts`.

- Next runs server actions from one client one at a time. A slow search would hold up Save Game behind it.
- Server actions can't be aborted.
- **The handler:**
  - requires a session (401 otherwise);
  - validates `q` (1–100 characters after trimming) and `first` (1–20) with a Zod schema;
  - calls `searchUsers` through `authQuery` with the selection of `components/search/actions.ts` **plus `profilePicture: profilePictureThumbnailFragment`**, which that selection lacks and the avatars need (Adv m9);
  - returns `{ users: PlayerSearchUser[] }` with `Cache-Control: no-store`;
  - its selection has a `validateOperation("query", …)` test.
- The existing invite dialog keeps its action. It is not refactored.

### 8.2 Guests and "Former player" everywhere

- **`individual-participant-list.tsx`:**
  - stops filtering out `GuestParticipant` (lines 45–49);
  - a guest row shows the guest mark (a `UserRound` icon in a muted circle, `aria-hidden`), the name with no link, and `Badge variant="secondary"` reading "Guest";
  - `participant === null` keeps "Former player" (merged);
  - P7 and X10: the label is text, not colour;
  - names in guest and "Former player" rows use `min-w-0 break-words line-clamp-2`, not `truncate` (GL S12).
- **`team-card.tsx`:**
  - the roster renders `team.guests` after the accounts, as `GuestRow` with the same badge;
  - `RosterRow` and `GuestRow` names use `min-w-0 break-words line-clamp-2`; `truncate` stays only where the name is a link to a page that shows it in full (GL S12);
  - `memberCount` counts both;
  - on a recorded game with an empty roster, the card shows "No players listed" instead of "This team is waiting for members".
- **Signed-out viewers (D9, Adv m3):** `GameParticipants` renders read-only for a signed-out viewer **only on logged games** (`isLogged`), where S6 says anyone with the link can view the game. Planned and live games keep today's behaviour (the list is hidden from signed-out viewers).
- **`participant-utils.ts`:**
  - `getParticipantName` takes `t: (key, values?) => string`;
  - a guest individual becomes `t("game.participants.guestName", { name })` → "{name} (Guest)";
  - `deriveTeamName` appends the same suffix to guest names;
  - so the hero's matchup, the score names and the cards all carry the label (P7).

### 8.3 Remove Me (T3, T4)

- **Who sees it.** On a recorded game, the viewer's own entry shows **Remove Me** instead of "Leave Game" or "Leave Team", whenever `viewerCan.leave` is true. That holds in every state (T5).
- **The confirmation** is `RemoveMeDialog`, an `AlertDialog`:
  - title "Remove yourself from this game?";
  - description "It will no longer appear on your profile, and any stats recorded for you here will be deleted.";
  - actions **Cancel** and **Remove Me** (destructive), following the dialog rules (§8.6): Cancel first and focused;
  - it closes on Escape and returns focus as §7.10 says (X7).
- **Where it renders (Adv m11).** `RemoveMeDialog` and `RemovePlayerDialog` are hoisted to `GameParticipants`, not rendered inside a roster row, so a live `TeamRosterUpdatedEvent` or participant event that removes the row while the dialog is open cannot unmount it. The dialog state holds the target (name, side, ids) captured when it opened.
- **The action** is `removeMe(raw)` in `participant-actions.ts`:
  - **Input:** a strict wire schema, `{ gameId: positive int } & ({ kind: "team"; teamInstanceId: positive int } | { kind: "individual"; participantId: positive int })`.
  - **Who "me" is** is derived on the server: for a team side the action reads `me { id }` and calls `removeUserFromTeamInstance(teamInstanceId, me.id)`. Singles calls `removeGameParticipant(participantId)`, and the server's own rules decide whether the caller may.
  - **Selections, one per union (Adv C1):** `RemoveUserFromTeamInstanceResult` → `[RemoveUserFromTeamInstanceResponse { teamInstance { id } }, errorFragment]`; `RemoveGameParticipantResult` → `[RemoveGameParticipantResponse { id }, errorFragment]`, each beside its call and each with a `validateOperation` test. `__typename` tells the members apart.
  - **Already removed counts as done (Adv m5).** `TeamInstanceNotFoundError`, `ParticipantNotFoundError` and `UserNotFoundError` (removed in another tab, or the side is gone) and `GameNotFoundError` (the game was deleted) return `{ success: true, alreadyGone: true }`: retrying would never help, and the person is not on the game.
  - **It does not `revalidatePath` the game page.** The client decides where to go, so a private game never flashes a 404 inside the action response.
- **After success:**
  1. `toast.add({ title: "You've been removed from this game.", type: "success" })`.
  2. Choose where to go, from `viewerGameRole` and `shareToken` captured **before** the call:
     - the game was deleted (`GameNotFoundError`): `router.replace("/games")`;
     - `viewerGameRole != null` (owner or editor stays a member): `router.refresh()`;
     - the game is PUBLIC with a `shareToken`: `router.replace(gameHref(game))`, then `router.refresh()` if the URL already matched. The person now views it as a link viewer and can still delete their media (T4);
     - otherwise: `router.replace("/games")`.
- **Failure:** the dialog stays open, the button is enabled again, and the dialog shows `<Alert variant="destructive">` "Couldn't remove you. Try again." above its footer (§8.6). No toast: a toast would sit under the dialog's blurred overlay.
- **Planned games are unchanged** (today's Leave flows).

**W2b attaches here.** The "added you" note (T2) will reuse `RemoveMeDialog`.

### 8.4 Organizer removal on recorded games (C3, always confirmed)

**On a recorded game, an organizer removing anyone always confirms**, in singles and in teams, whether or not that person has stats (Adv M8, GL M7, departure D16, Q4). The design no longer infers "who has stats":

- the page's stats lists are frozen at load for five of the six sports (only basketball has a live stats event), so a player's own stats saved after the organizer opened the page were invisible, and the organizer would delete them with no warning;
- confirming every time removes that inference, the 50-row `maybeMore` guess, and the need for a backend "has stats" field (former B-3).

**The control:** the organizer's `X` in the individual list, or the roster row's remove in a team card, opens `RemovePlayerDialog` (hoisted, §8.3). Its words are true whether or not stats exist:

| Where | Title | Description | Confirm |
|---|---|---|---|
| Team or doubles side, an account | "Remove {name}?" | "Any stats recorded for them in this game will be deleted." | **Remove {name}** |
| Singles side, an account or a guest | "Remove {name}?" | "Their side and its score will be removed, along with any stats recorded for them in this game." | **Remove {name}** |
| Singles side shown as "Former player" | "Remove this side?" | "This side and its score will be removed." | **Remove Side** |

- Guests in team rosters have no remove control in W2a (there is no guest-removal mutation, B-5), so the table has no team-guest row.
- **Planned and live games are unchanged:** a team card keeps its existing confirmation and the singles list keeps today's behaviour.
- **Failure:** an `Alert` inside the dialog (§8.6). **Success:** toast "{name} removed." and focus as §7.10 says.

**Fixes made in passing:**

- the remove buttons' `aria-label` becomes "Remove {name}" (`game.participants.removePlayer`);
- team-card `RosterRow` currently lacks the name;
- the team card's existing confirm buttons use `<AlertDialogAction variant="destructive">` instead of `bg-destructive text-destructive-foreground`: `--destructive-foreground` is not defined in `globals.css`, so their label inherits `--popover-foreground` at about 3.4:1 (light) and 2.1:1 (dark). `globals.css` also gains `--destructive-foreground` so the class works where it remains (GL S8 item 4).

### 8.5 Add Players on existing recorded games (P14)

The organizer can add accounts to an existing recorded game. This is the only place where someone who removed themselves can be found in search, so the P14 label needs this screen (question Q7).

**Entry points.** Both require a recorded game and `viewerCan.addParticipants`:

- each `TeamCard` gets **Add Players** (`min-h-11 px-3`), hidden when a capped side is full (doubles 2, guests counted);
- the singles list gets **Add Player** while fewer than 2 sides exist, for example after the organizer deleted a "Former player" side.

**`AddPlayersDialog`:**

- a `Dialog` with `PlayerSearch` (`allowGuests={false}`) and its own announcer;
- `DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain"`, and below `sm` top-aligned (`top-4 translate-y-0`) so the phone keyboard does not cover the search (GL S8 item 5);
- `excludedUserIds` = every account in the game;
- `selfRemovedUserIds` from `game.selfRemovedUsers`, which only the owner and editors receive;
- picked people appear as chips with Remove;
- **picks are capped** at the room left: for singles `2 − sides` (so one), for doubles `2 − players on that side` (guests counted). At the cap the search is hidden, as in the flow (Adv m9);
- an **Add** button submits. It stays enabled; pressing it with nothing picked shows "Pick at least one person." under the search (GL S8 item 6).
- Team: `addUsersToTeamInstance({ teamInstanceId, userIds })`. Singles: `addGameParticipant({ individual: { gameId, userId } })`.
- Both calls go through a new `addPlayersToSide(raw)` action with a strict wire schema: `{ gameId, side: { kind: "team"; teamInstanceId } | { kind: "individual" }, userIds: positive int[] (1–2 for individual, 1–50 for team) }`. The query is built from the parsed fields by name.

**Error selections, one per union (Adv C1).** Each mutation's error list is written for its own result union and sits beside its call in `participant-actions.ts`; there is no shared list:

```ts
// addUsersToTeamInstance → AddUsersToTeamInstanceResult
const addUsersToTeamInstanceErrors = [
  errorFragment, invalidInputErrorFragment,
  { __typeName: "UserNotFoundError", userId: true },
  { __typeName: "PlayerNotAddableError", userIds: true },
  { __typeName: "PlayerLeftGameError", userIds: true },
];
// addGameParticipant → AddGameParticipantResult
const addGameParticipantErrors = [
  errorFragment, invalidInputErrorFragment,
  { __typeName: "UserNotFoundError", userId: true },
  { __typeName: "PlayerNotAddableError", userIds: true },
  { __typeName: "PlayerLeftGameError", userIds: true },
];
```

The two lists happen to hold the same members today (both unions contain all five, `game.graphqls:1211, 1218`), but they are separate constants, so a change to one union never adds a fragment the other can't take. Each has a `validateOperation("mutation", …)` test. An inline fragment on a type that is not in the union fails validation for the whole operation, which is how the original shared list would have broken every score save.

**Error mapping** lives in `src/lib/participant-errors.ts`:

| Result | Shown |
|---|---|
| `PlayerNotAddableError.userIds` | under each chip: "You can't add {name} to this game." |
| `PlayerLeftGameError.userIds` | under each chip: "{name} removed themselves from this game." |
| `UserNotFoundError.userId` | under that chip: "This account no longer exists. Remove it and search again." |
| `InvalidInputError DUPLICATE_PLAYER` (field `userIds`, no index) | dialog `Alert`: "One of these people is already in this game. Remove them and try again." |
| `InvalidInputError SIDE_SIZE` | dialog `Alert`: "This side is full. Remove a player before adding another." |
| `GameReadOnlyError`, other errors, an unknown `__typename`, a throw | dialog `Alert`: "Couldn't add players. Try again." |

**Nothing is saved on any error.** The SDL says "nothing in the request was saved".

**On success:** toast "Players added", close the dialog, revalidate as today, and move focus as §7.10 says. The added people are notified by the server.

**Existing participant actions keep their selections.** The original design widened `joinTeam`, `addIndividualParticipant`, `addTeamParticipant`, `updateTeamParticipant` and `updateParticipantScores` with the shared list. That is dropped: it put `UserNotFoundError` into the two update mutations, whose unions don't have it, which would have failed every score save (Adv C1). It also bought nothing: those actions already select `errorFragment` (`... on Error { message }`), which returns the specific message of every error member. The only W2a change to `updateParticipantScores` is its input wire schema (§9.3).

**W2c attaches here.** W2c adds guests to this dialog (`allowGuests` with `GuestInput`) and folds it into the edit form for C1.

### 8.6 Dialog rules (GL S8)

These apply to `RemoveMeDialog`, `RemovePlayerDialog`, `AddPlayersDialog`, `DiscardChangesDialog` and `ShareLinkDialog`.

1. **Safe default focus.** In every `AlertDialogFooter`, `AlertDialogCancel` comes first in the DOM and receives `initialFocus`: Cancel for Remove Me and the organizer removal, **Keep Editing** for Discard.
2. **Return focus with a fallback.** `finalFocus` is the opener when it still exists, else the target in §7.10. Discard opens from an intercepted link click or a `popstate`, and Safari does not focus links on click, so its fallback is the element focused before it opened, else the H1.
3. **Errors inside the dialog.** A failure is shown as `<Alert variant="destructive">` above the footer, not as a toast: the toast portal renders under the dialog's blurred overlay at the same `z-50`. The confirm button is enabled again.
4. **Colour.** Confirm buttons are `<AlertDialogAction variant="destructive">` (see §8.4 for the `--destructive-foreground` fix).
5. **Sizing.** Content that can grow (Add Players) has `max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain`.
6. **Targets.** Every footer button is `min-h-11 px-3` (GL M5).
7. **Pending.** The confirm button shows "Removing…" or "Adding…" with `disabled` and `focusableWhenDisabled`.

---

## 9. The game page

### 9.1 Field selection (`gameQueryFields` additions)

```ts
origin: true,
startDay: true,
scoreRecorded: true,
shareToken: true,
recording: { recordedAt: true, recordedBy: userRefFragment },
selfRemovedUsers: userRefFragment,
```

The subscription's `game { … }` selection in `use-game-subscription.ts` gains `scoreRecorded` and `shareToken`. `game-live-reducer.ts` merges both in `GAME_EVENT`, beside `visibility`.

**Schema checks (Adv M1).** Each of these selections has a `validateOperation` test against `schema.graphqls` (synced by #128): `gameQueryFields` inside a `game` query, the subscription's selection, each of the six card and list selections (§9.4), and the notification fragments with the `addedToGame` additions. None of them selects a nullable and a non-null field under the same response name; `recording`, `selfRemovedUsers` and `shareToken` appear nowhere else in these selection sets.

### 9.2 Loading (`[id]/load-game.ts`)

```ts
export const getGamePage = cache(async (id: string, token: string | null, signedIn: boolean) =>
  (signedIn ? authQuery : query)({
    ...(signedIn ? { me: { id: true } } : {}),
    game: { ...gameQueryFields, __args: token ? { id, token } : { id } },
  }));
export async function loadGameStats(game: GameDetail, token: string | null, signedIn: boolean): Promise<InitialStats>
```

**The page:**

1. Read `params` and `searchParams` (Next 16 promises). Then `token = parseShareToken(searchParams.t)`.
2. Read the session.
3. `getGamePage(id, token, signedIn)`: **one** GraphQL document holding `me { id }` (signed in only) and `game` (Adv m8). Today these are two sequential `authQuery` calls, each of which calls `getSession` and `getAccessToken`, so an expired token was refreshed twice at once.
   - **When `me` fails (Adv N5).** `me: CurrentUser!` is non-null and requires authentication, and `getAuthHeaders` sends no token when a refresh fails for a moment. A failed `me` then nulls the whole `data`, game included, which would turn a readable PUBLIC game, or one opened with a valid `?t=`, into not-found. So when the response has `data == null` and an error whose `path` is `["me"]`, `getGamePage` sends a second request with `game` only, through `query` (no token), and returns it with `me` null: the viewer is treated as signed out for that render (no viewer actions, no subscription). Only a `game` that is still null after that leads to `notFound()`. A Vitest case in `app/game/load-game.test.ts` returns `data: null` with a `["me"]` error and asserts the game-only retry and a rendered game.
4. `loadGameStats`. It is the current per-sport code moved out of the page, unchanged except for three things:
   - `input: { gameIds: [game.id], ...(token ? { shareTokens: [token] } : {}) }`;
   - football and baseball send their three stats queries as **one** document with three root fields, instead of three parallel requests (one token fetch, Adv m8);
   - it runs for signed-out viewers too when a token is present, through `query`. The backend controllers carry no `@PreAuthorize`, but **verify** anonymous access during implementation; if it is refused, keep stats signed-in-only (§16).

**Metadata.** `generateMetadata` calls the same `getGamePage(id, token, signedIn)`, so `React.cache` dedupes it.

**Missing or unreadable game:**

- signed in with a null game: `notFound()`;
- signed out with a null or PRIVATE game: redirect to `/`, as today.

A PUBLIC logged game without its token comes back null, which matches the requirement's "not available".

### 9.3 What changes on the page

| Area | Change |
|---|---|
| Hero date line | When the game is recorded, the line reads "Played {date}" using the `hero` style. When `recordedBy != null`, it adds " · Recorded by @{username}". The "·" is `aria-hidden` (GL C8). The username is a `Link` to `/user/{username}` inside `TypographyMuted` (O5, D17, S8), with `underline underline-offset-2 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring rounded-sm`, so it is told apart from the muted text by more than colour (GL S16, X10). A `<time dateTime>` element wraps the date. Games that are not recorded keep today's line, but through `formatGameDate`. |
| Hero badges | A LOGGED PRIVATE game keeps the existing "Private" badge. |
| Score block, no score | When `!game.scoreRecorded`, the block shows `TypographyMuted` "No score recorded". From W2a-17 it adds a text **Add Score** button (`min-h-11 px-3`) when `canEdit`. Until then logged games without a score exist only through the API, so nobody misses the button. |
| Score block, Add Score (W2a-17, GL S18) | **Add Score** opens `RecordedScoreForm`, built on the log flow's `TotalsScoreFields`/`SetsScoreFields` (mobile layouts, one card per set, no horizontal scroll at 320 px) with the shared schemas, **not** the existing table forms. Those set `0` on an empty input (`extractScore` returns 0 when there is no metadata), so they would open at 0–0 and a blank save would record 0–0. `RecordedScoreForm` starts with every input blank; saving with all inputs blank is refused with `scoreIncomplete` ("Enter a score for both sides, or skip the score.") and nothing is sent. It saves through `updateParticipantScores`, building each entry's `metadata` with `toScoreInputs` (§7.3). The server then sets `scoreRecorded = true`, and the revalidate plus subscription bring it in. No 0–0 appears anywhere. |
| Score block, editing an existing score | The pencil keeps today's per-sport table form, which starts from the saved values. Its `bestOf` is fixed as §7.3 says (null or 0 → 3, bounded by the saved sets). Its horizontal scroll at 320 px is a known gap until W2c (§24). |
| `updateParticipantScores` | Gains a strict wire schema (W2a-10): entries are `{ id: positive int, isTeam: boolean, metadata: participantMetadataInputSchema }` (exactly one sport key, holding only that sport's fields, the same in every entry), 2 to 50 of them, and the query is built from the parsed fields. It no longer passes a client object into `__args` (Adv m1). Its result selection is unchanged. |
| Actions | **Copy Link** (§6). Edit passes `isRecorded` and `isLogged` (§10.4). Start, End, Invite and Finalize are already hidden by `viewerCan`. |
| Participants | On **logged** games, shown to signed-out viewers too, read-only (`currentUserId: number | null`; no buttons when null) (departure D9, Adv m3). Other games keep today's behaviour. Guests, Former player, Remove Me, the organizer's confirmation and Add Players as in §8. |
| Stats | On a recorded game with no rows, the empty copy is "No stats yet. Players can add their own." (ST5). Guests never get rows (ST6, already true: rows are by account). |
| Media | `GameMediaSection` gets a `shareToken` prop and forwards it to `loadGameMedia(gameId, after, token)`. Today load-more calls `game(id)` without a token, so it fails for link viewers. `loadGameMedia` gains a wire schema: `gameId` a positive integer, `after` a string of at most 200 characters or null, `token` through `parseShareToken` (Adv m1). A null game for a link viewer shows "This link no longer works. Ask someone in the game for a new one." (§6). |
| Live updates | `useGameSubscription({ enabled: game.origin !== GameOrigin.LOGGED \|\| isMember })`, where `isMember = viewerGameRole != null \|\| isParticipant` (computed before the hook). A link viewer of a logged game doesn't subscribe and sees changes on reload (backend Q1). |

### 9.4 Every existing surface that changes

| Surface | File(s) | Change |
|---|---|---|
| Create page | `game/page.tsx` | becomes the choice |
| Plan form | `game/plan/page.tsx`, `create-game-form.tsx` | moved; E4 nudge; Discard guard |
| Activity feed | `page.tsx` (feed branch), `feed/actions.ts`, `lib/types/feed.ts` | selection adds `startDay scoreRecorded shareToken`; cards via `GameCard` |
| Discover (home, signed-out) | `page.tsx` | selection adds the three fields (type parity; logged games never appear) |
| Games list (Discover / My Games) | `games/page.tsx`, `game/actions.ts loadMoreGames` | same |
| Profile history | `user/[username]/page.tsx buildGamesQuery`, `game-history.tsx` | same; E3 link |
| Cards | `game-card.tsx` | date-only; `<time dateTime>`; no relative time for date-only; when `!scoreRecorded` show the matchup headline instead of `GameScore`; `gameHref` |
| Game page | `game/[id]/page.tsx`, hero, score block, actions, participants, team card, individual list, stats, media, client, reducer, subscription | §9 |
| Edit dialog | `update-game-form.tsx`, `visibility-radio-group.tsx`, `game-detail-actions.tsx` | §10.4 |
| Notifications | `notification-item.tsx`, `graphql-fragments.ts`, `types/notification.ts` | on top of #128: `startDate startDay` inside the `addedToGame` alias; "… game on {date}"; title "Added to a Game" (§5.1) |
| FAB, tab bar | `new-game-fab.tsx`, `tab-bar.tsx`, `lib/game-form-routes.ts` | hidden below `lg` on `/game/plan`, `/game/log`; the desktop tab row stays (§2, Adv N3) |
| Back control | `back-button.tsx` | optional `href` renders a `Link`; the button form goes through `confirmNavigation` (§2) |
| Navbar search | `navbar-search.tsx`, `mobile-search-overlay.tsx` | each `router.push` wrapped in `confirmNavigation` (§11) |
| Sign-out | `user-avatar-menu.tsx`, `auth-button.tsx` | `clearGameDrafts()` before signing out (§7.6) |
| Toast | `components/ui/toast.tsx` | `motion-reduce:transition-none motion-reduce:transform-none` on the toast root and viewport transitions (X11) |
| Reduced motion elsewhere (GL S10) | `components/ui/skeleton.tsx`, `app/globals.css` | `motion-reduce:animate-none` on `Skeleton` itself; one rule `@media (prefers-reduced-motion: reduce) { [data-slot$="-content"], [data-slot$="-overlay"] { animation: none; } }` covers `Dialog`, `AlertDialog` and `Combobox` popups and overlays, which use `tw-animate-css` zoom and slide |
| Theme token | `app/globals.css` | `--destructive-foreground` defined in both themes (§8.4) |
| Combobox | `components/ui/combobox.tsx` | exports `ComboboxStatus` (§8.1) |
| Layout / i18n | `layout.tsx`, `i18n/request.ts` | tz cookie (§5.2) |

---

## 10. After saving: who sees what

### 10.1 Landing

- `router.replace(gameHref)`, so a PUBLIC game lands on `/game/{id}?t=…`.
- Toast "Game saved".
- The page shows the hero with "Played … · Recorded by @me", then the score, or "No score recorded" with Add Score.
- Copy Link appears when the game is PUBLIC.

The media panel of L7 is build step 3 (departure D7). Until then the existing media section, with its "Add" control, is the next step.

### 10.2 Viewer matrix (logged game)

| Viewer | Opens it | Sees | Can |
|---|---|---|---|
| Logger (owner) | always | everything; `selfRemovedUsers` | Edit (§10.4), Delete, Copy Link (PUBLIC), Add Score, Add Players, remove anyone (always confirmed, §8.4), stats for anyone, media; Remove Me if on a side |
| Editor | always | same | same as owner except ownership actions |
| Tagged account | always (T8) | everything | Remove Me, own stats (ST1), add media, Copy Link (PUBLIC) |
| Signed-in, not in it, with `?t=` (PUBLIC) | yes | everything except `selfRemovedUsers` | view; Copy Link; no subscription |
| Signed-in, reached via feed or profile list | yes, the card link carries `?t=` | same | same |
| Signed-out with `?t=` (PUBLIC) | yes | hero, participants (read-only, logged games only), media; stats if anonymous stats are allowed | view; Copy Link |
| Anyone without the token, or a PRIVATE game they're not in | no: signed in → not-found page; signed out → home | — | — |

### 10.3 Lists

- The game appears in the logger's and tagged players' profile history. The backend applies `gameHistoryVisible`.
- It appears in followers' feeds.
- It never appears in Discover (S7, server-side).

### 10.4 Edit on recorded and logged games (`update-game-form.tsx`)

The form must not break while W2c is pending. Today it always sends `startDate`, which the server refuses with START_NOT_EDITABLE.

**Recorded games** (`isRecorded`):

- the date field is not rendered, and `startDate` is never sent;
- the stat-entry radio is not rendered (STAT_ENTRY_MODE_FIXED);
- the description, location, format options and visibility remain.

**Logged games** (`isLogged`):

- `VisibilityRadioGroup options={[PUBLIC, PRIVATE]}` with the log labels and descriptions (§16 copy). Each description sits outside its label and is tied to its radio with `aria-describedby` (GL C10), for every game;
- when the current value is PUBLIC and the selection is PRIVATE, an inline `Alert role="status"` (polite, not an error) warns: "Links you've already shared will stop working.";
- `UpdateGameResult`'s `InvalidInputError` is selected (`invalidInputErrorFragment`; the union has it, `game.graphqls:1204`), with a `validateOperation` test. START_NOT_EDITABLE, STAT_ENTRY_MODE_FIXED, VISIBILITY_NOT_ALLOWED and DESCRIPTION_TOO_LONG map to their fields with the copy in §14.

**W2c attaches here.** W2c replaces this with the full logged-game edit:

- the `WhenSection` reused from the log flow (with `UpdateGameInput.start`);
- sides through `SideEditor`;
- the C2 copy "To change the sport, delete this game and log it again.";
- the C5 delete copy.

---

## 11. Unsaved changes (E2, L6)

`useUnsavedChangesGuard({ dirty, formRef })` (`src/hooks/use-unsaved-changes-guard.ts`) and `DiscardChangesDialog` serve both forms. The hook returns `{ dialog, release, confirmNavigation, onUserInput }`. It is built and proven first on today's create form (W2a-2), before the log flow depends on it.

**The dialog:**

- title "Discard this game?";
- description "What you've entered will be lost.";
- actions **Keep Editing** (first, focused) and **Discard** (§8.6).

**Arming (Adv M2).** The guard is *armed* while `dirty` is true. `dirty` is the derived boolean from `useStore` (§7.2; on the create form, the same selector over its own values), so the hook re-renders exactly when it flips. Values the form sets by itself (the local-date correction, a draft restore) go through `resetDefaults`, which updates the defaults held in state together with `form.reset` (§7.2, Adv N1), and do not arm it. Leaving a pristine form never asks.

**The create form (W2a-2, Adv N1).** Today `CreateGameForm` passes `defaultValues` inline with `startDate: new Date()` (`create-game-form.tsx:61-64`), so every render offers TanStack a new default date, and `update` writes it into an untouched form. W2a-2 moves its defaults into `const [defaults] = useState(() => ({ …, startDate: new Date() }))`, created once, and computes `dirty` against that `defaults` object with the same value comparison (Dates compared by time). Without this, `dirty` compares against a later `startDate` after the first edit and never returns to false.

**What it covers while armed:**

1. **Reload, close, a typed address, or a full-page navigation:** `beforeunload` with `preventDefault()`. The browser shows its own prompt, as browsers require.
2. **In-app links,** including the navbar, the notification links and the form's back link (an anchor now, §2): a capture-phase `click` listener on `document` for same-origin `a[href]` without modifier keys, `target` or `download`.
   - It calls `preventDefault`, stores the `href`, and opens the dialog.
   - **Discard** disarms, clears any draft, `await release()`, then `router.push(href)`.
3. **Programmatic navigation outside the form (Adv M4):** `src/lib/navigation-guard.ts` holds one active guard. It exports `confirmNavigation(go: () => void)` and `registerNavigationGuard(handler): () => void`. The hook registers itself while mounted. `confirmNavigation` calls `go()` at once when no armed guard is registered; otherwise it opens the dialog, and **Discard** disarms, clears the draft, `await release()`, then calls `go()`. The navbar search (`navbar-search.tsx`, three `router.push` calls), the mobile search overlay (`mobile-search-overlay.tsx`) and `BackButton`'s button form (§2) wrap their navigation in it. Sign-out is a full-page navigation and is covered by `beforeunload`. Any future `router.push` in shared chrome (navbar, search, notifications) must go through `confirmNavigation` too.
4. **Browser Back and Forward (a history entry):**
   - **When the entry is pushed (Adv M3):** only from a user-activated event inside the form. The form root has `onInputCapture`, `onChangeCapture` and `onClickCapture` handlers that call `guard.onUserInput()`; the first call pushes one entry with `history.pushState({ ...history.state, __pgGuard: true }, "", location.href)`, marked so the guard can tell its own entry from the form's (Adv N7). It is never pushed from an effect, so Chromium's history-manipulation intervention (which lets Back skip entries added without user activation) never applies. A restored draft or a mount-time date correction pushes nothing.
   - The copied state (`__NA` and the tree) makes the App Router treat the later `popstate` as a no-op restore.
   - **Which `popstate` the guard acts on (Adv N7):** only one that lands on an **unmarked** entry with the form's URL, which is the form's own entry, reached by Back from the guard's. A `popstate` that lands on the **marked** entry is a Forward back onto the guard's entry, and the guard does nothing, so Forward never bounces.
   - **Back while armed:** the `popstate` lands on the form's own entry with the same URL, and the dialog opens.
     - **Keep Editing:** pushes the marked entry again (inside the button's click, a user activation).
     - **Discard:** disarms, clears the draft, and calls `history.back()` once more, which lands where the user was going (the choice page, after E4 too).
   - **Back while not armed (GL S9 item 1):** the user typed and then undid it, or only clicked inside the form, so the entry exists but there is nothing to lose. The `popstate` handler sees an unmarked entry with the same URL and calls `history.back()` once more, so one Back press goes back, with no dead press.
5. **`release(): Promise<void>` (Adv M3).** Every programmatic leave calls it first: Save success (§7.6), the E4 switch (§2), Discard from a link or `confirmNavigation`, and Open Saved Game (§7.6). It disarms, and if the guard's entry is on top it calls `history.back()` and resolves on the matching `popstate` (ignored by the dialog logic while releasing), with a 1 s timeout as a safety net. Then `router.replace(...)` replaces the form's own entry, not the guard's, so:
   - after **Log It Instead**, history is `[…, /game, /game/log]`, and Back from the log form reaches the choice;
   - after **Save**, history is `[…, /game, /game/123?t=…]`, and Back never shows a blank or submitted form.
   - If no entry was pushed, `release` resolves at once.
6. **Sign In from the session-ended `Alert`:** the guard disarms (no `release` needed: the OAuth redirect is a full-page navigation), so no "Leave site?" prompt appears; the entries are already in the draft (§7.6).

**The fallback, fully specified (Adv M3, Q3 of the first version).** If the history entry proves unreliable on an engine (R1), item 4 is switched off by one constant in the hook, and nothing else changes:

- Back then leaves the form without a dialog;
- the draft (§7.6) has been written on every change, so on return to `/game/log` the user sees "You have an unsaved game from {time}." with **Restore It**, which brings back the entries and the `requestId`;
- items 1–3 and 5 keep working.
- That would no longer meet E2's "going back asks the user to confirm", so taking the fallback is a departure the owner must approve at that time (§22, Q3).

**Tests.** Vitest: `beforeunload` only when armed; anchor click intercepted and resumed on Discard; `confirmNavigation` passes through when clean and asks when armed; the entry is pushed on the first input, marked with `__pgGuard`, never on mount or restore; popstate onto an unmarked same-URL entry opens the dialog when armed and passes through when clean; popstate onto the marked entry (Forward) does nothing; Keep Editing re-pushes a marked entry; `release` pops the entry and resolves. Create form (Adv N1): change a field, change it back, **re-render**, and assert `dirty` is false and the values are the original ones; render twice without input and assert the default `startDate` did not change. Log form: after `resetDefaults` (restore, date correction), **force a re-render** and assert the restored or corrected values are still in the inputs and `dirty` is false; both cases fail on a plain `form.reset`. Playwright on all three engines: back link on a dirty form opens the dialog; browser Back on a dirty form opens it, Keep Editing stays, Discard reaches `/game`; a pristine form leaves without a dialog; typing then clearing (after the re-render that follows) leaves with one Back press; on a pristine form that was clicked, Back then Forward does not bounce; Log It Instead then Back reaches `/game`; save then Back reaches `/game`; a restored draft then Back (W2a-16).

This is the riskiest piece of the client work (§20, R1).

---

## 12. States for every screen

| Screen | Loading | Empty | Error | Pending | Disabled |
|---|---|---|---|---|---|
| Choice `/game` | server-rendered; no loader | n/a | n/a | n/a | n/a |
| Plan `/game/plan` | as today | n/a | as today (the E4 nudge is a polite status, not an error) | "Saving…" as today | as today |
| Log `/game/log` | `loading.tsx`: Skeletons (no pulse under reduced motion) for H1 + 4 section blocks, plus a visually hidden "Loading…" with `role="status"` (GL C13) | sides start with "You" / empty side 2; score empty; caption/location empty; a saved draft offers **Restore It** | field errors, chip errors, form `Alert`; Save stays enabled after an error; "This game was already saved" (§7.6) | Save shows a spinner and "Saving…", `disabled` + `focusableWhenDisabled`; the form is `aria-busy` and read-only (§7.2); a second tap is ignored | Save never disabled for validity (errors show on press); the search is hidden while the side is full |
| Score fields | static, no loader | "No score" after Skip with **Add Score** | score `FieldError` | — | read-only while saving |
| PlayerSearch | status "Searching…" | status "No people found…" (+ guest option) | status "Couldn't search…" (+ guest option) | — | `disabled` prop, `focusableWhenDisabled` |
| Add Players dialog | as search | Add stays enabled; with nothing picked it says "Pick at least one person." | per-chip + `Alert` in the dialog | "Adding…", `disabled` + `focusableWhenDisabled` | — |
| Remove Me / organizer removal dialogs | — | — | `Alert` in the dialog; the dialog stays open | confirm button "Removing…", `disabled` + `focusableWhenDisabled` | — |
| Game page, logged | existing `loading.tsx` if any, otherwise streaming | no score: "No score recorded"; no stats: ST5; no media: existing empty state; empty side: "No players listed" | not-found / redirect; media load-more for a dead link: "This link no longer works…" | Copy Link n/a | Add Score only for `canEdit` |
| Copy Link | — | — | `ShareLinkDialog` with the URL to copy by hand | — | hidden when there is no token |
| Cards | as lists | matchup headline when no score | as lists | — | — |

---

## 13. Accessibility and mobile (§15)

| # | How |
|---|---|
| X1 | Single column. `min-w-0` everywhere a name appears. The sport grid is `grid-cols-2 min-[360px]:grid-cols-3`. The mobile tab bar and the FAB are hidden on the form routes, so nothing covers the sticky Save bar, and one `scroll-padding-bottom` rule keeps every focused field above it (§7.1, GL M1). Score sets stack vertically, one card per set, never a wide table; Add Score on the game page uses the same fields (§9.3). Playwright at 320 × 640 checks `document.documentElement.scrollWidth <= 320`; at 360 × 640 it focuses the caption textarea and the last score input and asserts their rects do not intersect the Save bar's rect. |
| X2 | Every icon-only control is `size="icon" min-h-11 min-w-11` (the `icon` size alone is 36 px). Text buttons in the flow and dialogs (Add Time, Remove Time, Skip No Score, Swap Sides, Add Set, Add Score, Copy Link, Remove Me, Add Players, Restore It, dialog actions) are `min-h-11 px-3`. Save Game is `h-11 w-full`. The "I didn't play" row is one `min-h-11` label. Sport and format radio cards are at least 44 px tall. Combobox items are `min-h-11`. Playwright at 360 px asserts a bounding box of at least 44 × 44 for each (GL M5). |
| X3 | Score inputs are `type="text" inputMode="numeric" pattern="[0-9]*" autoComplete="off" enterKeyHint="next"` with `tabular-nums`. The search uses the attributes in §8.1 (`autoCapitalize="words"`, departure D18). Team names get `autoComplete="off"`. Every input has a meaningful `name` (`date`, `time`, `side-1-name`, `caption`, `set-1-side-1`, …, GL C15). Paste is never blocked. |
| X4 | The BaseUI combobox with `autoHighlight`; Enter never submits the form (§7.1). DOM order is visual order: Side 1, Swap Sides, Side 2, the "I didn't play" row. |
| X5 | Every field is a `Field` with a `FieldLabel`; sides are `FieldSet`s with a legend. Errors are tied by id and `aria-describedby` with `aria-invalid`, are not live regions, and focus goes to the first error's named control (§7.4). |
| X6 | Focus goes to the H1 on page entry. There are no steps (single page). |
| X7 | `AlertDialog` (BaseUI) traps focus and closes on Escape. Cancel or Keep Editing is first and focused; focus returns to the opener, or to the §7.10 target when the opener is gone (§8.6). |
| X10 | "Guest", "Final" and "Recorded by" are text badges or text; the "Recorded by" link is underlined. |
| X11 | Toasts, `Skeleton`, and every `Dialog`, `AlertDialog` and `Combobox` popup and overlay have no motion under `prefers-reduced-motion` (§9.4). Spinners use `motion-reduce:animate-none`. |
| X12 | **Corrected.** Native date input with `min`/`max`, but those do not make out-of-range days unselectable everywhere: iOS's wheel ignores them and Chromium does not announce greyed days. X12's "announced as unavailable" is met by the range stated in the field's description ("Between {min} and today."), and L2 by validation on change (§5.3). |
| X13 | `min-w-0 break-words line-clamp-2` on names in chips, combobox rows and roster rows, `break-words` on captions; `truncate` only where a link leads to the full text. Over-length names show an error next to the field. |
| X14 | Toasts use the toast region (polite). The search status, the announcer and the nudge are polite. Field errors are not live; focus carries them. At most one `role="alert"` at a time (§7.4). |
| X15 | No `autoFocus` anywhere in the flow. The Add Players dialog focuses its title on touch devices (§8.1). |
| X16 | `focus-visible:ring-2 ring-ring` on the choice cards, combobox items, chips, the sport radios (custom cards) and the "Recorded by" link. |

---

## 14. i18n keys (`messages/en.json`)

New strings follow §16: Title Case buttons, curly quotes and apostrophes, "…", ICU plurals, `{count, number}` for numbers, and a non-breaking space (` `, written ` ` in the JSON) between a word and its number in "Side 1", "Team 1", "Set 1" and "Game 1" (GL C8). This section is the source of truth for every string; other sections quote English for reading only (GL C14). Existing strings are not touched, except `notification.addedToGame` from #128 (§5.1).

```jsonc
"game": {
  "create": {
    "meta": { "choiceTitle": "Create Game", "planTitle": "Plan a Game", "logTitle": "Log a Game You Played" },
    "plan": { "title": "Plan a Game", "description": "Set a time and invite people to join." },
    "log": { "title": "Log a Game You Played", "description": "Record a game that already happened, with the score, players and videos." },
    "pastDateNudge": "That time has passed. Log it as a game you played?",
    "logItInstead": "Log It Instead",
    "backToCreate": "Back to Create Game"
  },
  "discard": { "title": "Discard this game?", "description": "What you’ve entered will be lost.", "confirm": "Discard", "cancel": "Keep Editing" },
  "draft": { "found": "You have an unsaved game from {time}.", "restore": "Restore It", "discard": "Discard It" },
  "log": {
    "sections": { "sport": "What did you play?", "when": "When did you play?", "who": "Who played?", "score": "Final score", "caption": "Caption (optional)", "location": "Location (optional)", "visibility": "Who can see this game?" },
    "loading": "Loading…",
    "sport": "Sport", "format": "Format",
    "date": "Date", "dateRange": "Between {min} and today.",
    "addTime": "Add Time", "removeTime": "Remove Time", "time": "Time (optional)", "timeZoneNote": "In your time zone ({zone}).",
    "timeZoneSelect": "Your time zone",
    "side": "Side {number}", "sideNamed": "Side {number}: {name}", "teamName": "Team name", "defaultTeamName": "Team {number}",
    "you": "You", "didNotPlay": "I didn’t play in this game", "swapSides": "Swap Sides",
    "addPlayers": "Add Players", "searchPlaceholder": "Search people or type a name…",
    "addGuest": "Add “{name}” as a guest", "guestTooLong": "Shorten the name to 50 characters or fewer.",
    "guest": "Guest", "guestHint": "Use a first name or nickname. Anyone who can see this game will see it.",
    "removePlayer": "Remove {name}",
    "search": {
      "typeMore": "Type 2 or more letters to search people.",
      "searching": "Searching…",
      "found": "{count, plural, one {# person} other {# people}} found",
      "noneWithGuest": "No people found. You can add “{name}” as a guest.",
      "none": "No people found.",
      "failedWithGuest": "Couldn’t search. Try again, or add “{name}” as a guest.",
      "failed": "Couldn’t search. Try again."
    },
    "announce": {
      "added": "{name} added to {side}.", "removed": "{name} removed from {side}.", "swapped": "Sides swapped.",
      "youAddedBack": "You were added back to {side}.", "scoreCleared": "Score cleared because the sport changed.",
      "charactersLeft": "{remaining, plural, one {# character} other {# characters}} left.", "atLimit": "At the limit."
    },
    "skipScore": "Skip, No Score", "addScore": "Add Score", "noScore": "No score",
    "set": "Set {number}", "gameNumber": "Game {number}", "addSet": "Add Set", "addGame": "Add Game", "removeSet": "Remove Set {number}", "removeGame": "Remove Game {number}",
    "tiebreak": "{name} tiebreak points",
    "captionPlaceholder": "e.g. Saturday run at the park…", "captionCount": "{count, number}/{max, number}",
    "visibility": {
      "public": "Anyone with the link", "publicDescription": "It won’t appear in Discover, and no one else can join.",
      "private": "Only people in this game", "privateDescription": "Only the players and organizers can see it.",
      "rotationWarning": "Links you’ve already shared will stop working."
    },
    "save": "Save Game", "saving": "Saving…", "saved": "Game saved", "signIn": "Sign In",
    "savedEarlier": {
      "title": "This game was already saved",
      "description": "Your earlier save went through before your last changes, so those changes aren’t in it. Open the game to check it and fix what’s different.",
      "open": "Open Saved Game"
    },
    "errors": {
      "saveFailed": "Couldn’t save the game. Your entries are still here. Try again.",
      "savedNotReadable": "This game was saved earlier, but you can no longer open it. Save again to log it as a new game.",
      "sportRequired": "Choose a sport.", "formatRequired": "Choose a format.",
      "dateInvalid": "Enter a date.", "dateFuture": "Pick a date that has already happened.", "dateTooOld": "Pick a date within the last 2 years.",
      "timeInvalid": "Enter a time.", "timeFuture": "Pick a time that has already passed.", "timeNotOnDate": "Pick a time on {date}.",
      "sideNeedsPlayer": "Add a player to each side.", "sideEmpty": "Give each side a name or add a player.", "sideSize": "This side has too many players. Remove one to continue.",
      "nameBlank": "Enter a name.", "nameTooLong": "Use at most 50 characters.",
      "duplicate": "{name} is already in this game.", "notAddable": "You can’t add {name} to this game.", "accountMissing": "This account no longer exists. Remove it and search again.",
      "noRoomForYou": "Remove a player to make room for yourself.",
      "scoreIncomplete": "Enter a score for both sides, or skip the score.", "invalidScore": "This score doesn’t fit this sport’s rules. Check each set and try again.",
      "captionTooLong": "Use at most 1,000 characters.", "visibility": "This option isn’t available for this game. Choose another.",
      "rateLimited": "You’ve logged a lot of games in the last hour. Try again in {minutes, plural, one {# minute} other {# minutes}}.",
      "sessionEnded": "We couldn’t confirm you’re signed in. Sign in again to save this game. Your entries will be kept.",
      "timeZone": "We couldn’t use your device’s time zone. Choose yours, then save again."
    }
  },
  "recorded": { "played": "Played {date}", "recordedBy": "Recorded by <link>@{username}</link>" },
  "share": {
    "copyLink": "Copy Link", "copied": "Link copied",
    "dialogTitle": "Share Link", "copyFailed": "Couldn’t copy the link. Select it and copy it yourself.", "linkLabel": "Link to this game",
    "linkGone": "This link no longer works. Ask someone in the game for a new one."
  },
  "scoreboard": { "noScoreRecorded": "No score recorded", "addScore": "Add Score" },          // merged into the existing object
  "participants": {                                                                            // merged into the existing object
    "guest": "Guest", "guestName": "{name} (Guest)", "removePlayer": "Remove {name}",
    "removeMe": "Remove Me", "removeMeTitle": "Remove yourself from this game?",
    "removeMeDescription": "It will no longer appear on your profile, and any stats recorded for you here will be deleted.",
    "removing": "Removing…", "removedToast": "You’ve been removed from this game.", "removeMeFailed": "Couldn’t remove you. Try again.",
    "removePlayerTitle": "Remove {name}?", "removePlayerConfirm": "Remove {name}", "playerRemoved": "{name} removed.",
    "removeTeamPlayerDescription": "Any stats recorded for them in this game will be deleted.",
    "removeSinglesPlayerDescription": "Their side and its score will be removed, along with any stats recorded for them in this game.",
    "removeFormerSideTitle": "Remove this side?", "removeFormerSideDescription": "This side and its score will be removed.", "removeSide": "Remove Side",
    "leftGame": "{name} removed themselves from this game.",
    "addPlayers": "Add Players", "addPlayer": "Add Player", "add": "Add", "adding": "Adding…", "playersAdded": "Players added",
    "pickSomeone": "Pick at least one person.",
    "addFailed": "Couldn’t add players. Try again.", "alreadyInGame": "One of these people is already in this game. Remove them and try again.", "sideFull": "This side is full. Remove a player before adding another.",
    "noPlayersListed": "No players listed"
  },
  "stats": { "noStatsRecorded": "No stats yet. Players can add their own." }                   // merged
},
"notification": {                                                                              // #128's keys, changed (§5.1)
  "addedToGame": {
    "title": "Added to a Game",
    "body": "{hasAddedBy, select, yes {<link>{displayName}</link>} other {Someone}} added you to {hasGame, select, yes {a {sportType} game on {date}} other {a game}}"
  }
},
"profile": { "games": { "logGame": "Log a Game You Played" } }                                 // merged
```

`game.updateErrors.*` for START_NOT_EDITABLE, STAT_ENTRY_MODE_FIXED, VISIBILITY_NOT_ALLOWED and DESCRIPTION_TOO_LONG:

- "The date of this game can’t be changed here."
- "Stat entry can’t be changed on this game."
- "This option isn’t available for this game. Choose another." (GL S15; the backend's own copy gave no next step)
- "Use at most 1,000 characters."

---

## 15. UI components

**Used as installed:**

- `alert-dialog`, `alert`, `badge`, `button`, `checkbox`;
- `combobox` (`player-search`), `dialog`, `empty`, `field` (`FieldGroup`, `Field`, `FieldSet`, `FieldLegend`, `FieldLabel`, `FieldDescription`, `FieldError`);
- `input`, `radio-group`, `skeleton`, `textarea`, `toast`, `typography`, `user-avatar`, `separator`.

**Not added:**

- **`Spinner`:** the existing `Loader2` with `animate-spin motion-reduce:animate-none` stays in use, to match current code.
- **`ToggleGroup`:** not used, because required single choices are radios.

**Custom radio cards** (sport) are `RadioGroupItem`s rendered through BaseUI's `render` prop into a labelled card.

**No new shadcn components are needed.** Three installed ones change slightly: `combobox.tsx` exports `ComboboxStatus` (Base UI's `Combobox.Status`); `skeleton.tsx` gains `motion-reduce:animate-none`; the dialog and popup animations are stopped under reduced motion by one `globals.css` rule rather than by editing each component (§9.4). The time-zone fallback is a native `<select>` styled like `Input` (§5.3), not the `Select` component, because the list is long and short-lived and native is the most accessible choice on phones.

---

## 16. Tests

### 16.1 Vitest (`__tests__/`, jsdom, `fireEvent`; no new packages)

**Schema contract (Adv M1).** Every selection this design adds or changes is checked with `validateOperation` from `__tests__/helpers/schema-contract.ts` (it builds the schema from `HEAD:schema.graphqls`, which #128 synced), as #128 does for the notification operations. A string snapshot cannot catch an inline fragment on a type outside its union (Adv C1) or two same-named fields of different nullability (the trap #128's alias avoids); validation does. The cases:

| Selection | Test file |
|---|---|
| `gameQueryFields` in the `me` + `game` document | `app/game/load-game.test.ts` |
| the stats documents (one per sport, with `shareTokens`) | `app/game/load-game.test.ts` |
| the game subscription's selection | `hooks/use-game-subscription.test.ts` |
| the six card and list selections (`page.tsx` feed and Discover, `games/page.tsx`, `loadMoreGames`, `feed/actions.ts`, `buildGamesQuery`) | each file's existing test, or `lib/game-selections.test.ts` |
| `notificationInlineFragments` with `startDate startDay` in `addedToGame` | `lib/graphql-fragments.test.ts` (extends #128's case) |
| `logGame` | `app/game/log-actions.test.ts` |
| `removeMe` (both mutations), `addPlayersToSide` (both mutations), `updateParticipantScores` | `app/game/participant-actions.test.ts` |
| `updateGame` with `InvalidInputError`; `loadGameMedia` with a token | `app/game/actions.test.ts` (exists) |
| the search route's `searchUsers` with `profilePicture` | `app/api/users/search/route.test.ts` |

| File | Cases |
|---|---|
| `lib/game-date.test.ts` | date-only renders the same day with formatter `timeZone` "Pacific/Kiritimati" and "Pacific/Pago_Pago"; never contains a time; timed renders a time and a zone name in `hero`; `isDateOnly`; `gameDateTimeAttr` |
| `lib/time-zone.test.ts` | `isValidTimeZone` accepts "America/Chicago" and "UTC", accepts an alias the runtime canonicalises, rejects "", 65 chars, "Not/AZone", "Etc/Unknown" and "+05:00" (rejected because it is not in `Intl.supportedValuesOf`, so the result does not depend on the Node version, Adv m6); `todayInZone`; `zonedWallTimeToInstant` |
| `components/playground/time-zone-sync.test.tsx` | writes the cookie when it differs; refreshes only when a `[data-tz-sensitive]` element exists; does nothing when equal |
| `lib/game-links.test.ts` | `parseShareToken` accepts 22-char url-safe, rejects arrays, 21 and 23 chars, `%`; `gameHref` with/without token, encoding |
| `lib/request-id.test.ts` | UUID v4 shape with and without `crypto.randomUUID` (stubbed with `vi.stubGlobal`) |
| `lib/game-draft.test.ts` | round trip; refused and removed for another `userId`, another mode or game id, `v` ≠ 1, older than 24 h, values failing the draft schema; `clearGameDrafts` removes every `playground:game-draft:*` key and nothing else |
| `lib/navigation-guard.test.ts` | `confirmNavigation` calls `go` at once with no guard or a clean one; asks an armed one; unregister |
| `lib/score/score-schemas.test.ts` | moved rules unchanged: tennis tiebreak only on 7–6 for the loser, set counts, non-negative integers |
| `lib/score/score-wire-schema.test.ts` | one sport key only; unknown keys stripped; a crafted key never reaches the output; negative and fractional values refused |
| `lib/score/best-of.test.ts` | tennis 0–3 sets → 3, 4–5 → 5, skipped → 3; pickleball ≤ 3 games → 3, 4–5 → 5; volleyball → 5; others → null |
| `components/game/game-score-block.test.tsx` | `tennisBestOf` 0 → the form accepts 3 sets; a saved 4-set score with `bestOf` 3 stays editable; `!scoreRecorded` shows "No score recorded"; Add Score opens blank fields (W2a-17) and a blank save is refused with `scoreIncomplete` without calling the action |
| `lib/log-game/log-game-schema.test.ts` | per format: singles 0/1/2, doubles 0/1/2/3 incl. guests, team name-only ok, team blank name + no players → sideEmpty; name 50/51; blank guest; duplicate account; date today/tomorrow/2y/2y+1d (now injected, incl. Feb 29); time future today; time on a past day; score partial → scoreIncomplete; all blank → ok; skipped → ok; caption 1000/1001; `timeZone` invalid; `sameLogValues` |
| `lib/log-game/build-log-game-input.test.ts` | self → `{ userId: me }`; guests trimmed; singles no name; team blank name → null; `at` omitted when no time; `at` from an overriding `timeZone`; `EnumType` for format/visibility; `bestOf` always set for set sports; `playerKeyAt` index map; score omitted when skipped; the full string snapshot including all six `... on` members; extra keys on the input never appear in the output |
| `lib/log-game/log-game-errors.test.ts` | one case per row of §7.4, including `sides[1].players[0].newGuestName`, the userId fanning out to two chips, `PlayerNotAddableError` with two ids, rate-limit minutes rounding, unknown code fallback, unknown `__typename`, the focus-target function |
| `lib/log-game/log-game-wire-schema.test.ts` | rejects an injected enum string (`"SINGLES } mutation {"`), 3 sides, 51 players, non-UUID, a `timeZone` the runtime doesn't know, a score with a foreign key |
| `app/game/log-actions.test.ts` | mocks `@/lib/graphql-request` and `@/lib/auth`: unauthorized without session; badRequest on invalid input (no fetch made); `invalidTimeZone`, not `badRequest`, for a zone the runtime's list lacks (no fetch made, Adv N4); each union member mapped; top-level `UNAUTHORIZED`, `FORBIDDEN`, `INTERNAL_ERROR`; thrown fetch → unexpected; success revalidates; `savedEarlier` true when `recordedAt` is 3 s before the send and false when after; `validateOperation` |
| `app/game/participant-actions.test.ts` | `removeMe`: wire schema refuses foreign keys; team path reads `me { id }`; not-found members → success with `alreadyGone`; `addPlayersToSide`: wire schema, 1–2 ids for individual; `updateParticipantScores`: wire schema; each selection validated |
| `app/api/users/search/route.test.ts` | 401 without a session; 400 on `q` of 0 or 101 characters; `no-store`; selection validated |
| `lib/participant-errors.test.ts` | NotAddable / LeftGame / UserNotFound / DUPLICATE_PLAYER / SIDE_SIZE / unknown `__typename` mapping |
| `components/game/player-search.test.tsx` | typing debounced (fake timers) → fetch called once; stale response ignored; followed/followers first; guest option last and disabled over 50; excluded ids hidden; P14 item disabled with text; `autoHighlight` highlights the first option; Enter picks; Enter while searching or with nothing to pick does nothing and does not submit the form; Escape closes; the status line's settled messages, including one character; no trigger button rendered |
| `components/game/log/log-game-form.test.tsx` | "You" on Side 1 with no remove button; "I didn't play" removes and restores; Swap Sides announces; singles side hides search when full and focus moves to the new chip's Remove; chip removal moves focus to the next chip; format switch keeps players and shows sideSize; Enter in the team-name input does not call `logGame`; after a restore and a forced re-render the restored values are still in the inputs, and after the local-date correction and a re-render the corrected date is still there (both fail on a plain `form.reset`, Adv N1); the guard is not armed after mount, after the correction or after a restore, and is armed after one edit; Save → "Saving…" with focus kept on the button and inputs read-only; two rapid clicks → one `logGame` call; same `requestId` on retry after a failure; unknown outcome + edits + `savedEarlier` → "This game was already saved" and no navigation; unknown outcome + edits + a union error → errors shown and the snapshot cleared; unknown outcome + edits + `unauthorized` or `badRequest` → snapshot kept, and a later replay with `savedEarlier` shows "This game was already saved" (Adv N2); `forbidden` → `savedNotReadable`, a new `requestId`, snapshot cleared (these unknown-outcome cases arrive with W2a-15, §21); after a failed submit with three errors at most one `role="alert"`; first error focused after a server `DUPLICATE_PLAYER`; success releases the guard, then calls `router.replace` with `?t=` |
| `hooks/use-unsaved-changes-guard.test.ts` | the cases listed in §11 |
| `components/game/remove-me-dialog.test.tsx` | T3 copy; Cancel first and focused; confirm calls action; success → toast + navigation branch per case, including `alreadyGone`; failure shows an `Alert` in the dialog, no toast |
| `components/game/remove-player-dialog.test.tsx` | always opens on a recorded game, singles and team; the three descriptions; not used on planned games |
| `components/game/copy-game-link-button.test.tsx` | success toast; a rejecting `writeText` and a missing `navigator.clipboard` open `ShareLinkDialog` with the full URL selected |
| `components/game/game-card.test.tsx` (extend or new) | no `GameScore` when `!scoreRecorded`; date-only has no relative time; `<time dateTime>`; link has `?t=` |
| `components/game/individual-participant-list.test.tsx` | guest row with "Guest"; Former player; names wrap instead of truncating |
| `components/game/update-game-form.test.tsx` | recorded: no date, no stat mode, `startDate` never sent; logged: two options, polite warning on PUBLIC→PRIVATE |
| `components/notification/added-to-game-notification.test.tsx` (extends #128's) | the date played appears, date-only in UTC; a null game keeps "a game" with no link |

### 16.2 Playwright (`tests/pages/`)

**Fixtures:**

- **`tests/fixtures/test-fixtures.ts`:** overrides `context` to add the `tz` cookie (the context's `timezoneId`, else `"UTC"`) before any page loads (§5.2, Adv M10).
- **`playwright.config.ts`:** `use: { timezoneId: "UTC" }` at the top level, so the default context and the cookie agree on any host (Adv N6).
- **`tests/fixtures/mock-data/games.ts`:**
  - `mockGame` gains defaults `origin: "PLANNED"`, `startDay: null`, `recording: null`, `scoreRecorded: true`, `selfRemovedUsers: []`, `shareToken: null`. Existing tests are unaffected.
  - New `mockLoggedGame(overrides)` returns `COMPLETE`, `LOGGED`, `startDay: "2026-11-22"`, `recording { recordedBy: mockUserRef("dev"), recordedAt }`, `scoreRecorded: false`, `shareToken: "AbCdEfGhIjKlMnOpQrStUv"`, `visibility: "PUBLIC"`, and `viewerCan` per role.
  - New `mockGuestParticipant(name)`.
- **New `tests/fixtures/mock-data/log-game.ts`:**
  - `mockLogGameSuccess(id, token)`;
  - `mockLogInvalidInput(field, code)`;
  - `mockLogPlayerNotAddable(ids)`;
  - `mockLogUserNotFound(id)`;
  - `mockLogRateLimited(seconds)`;
  - `mockTopLevelError(classification)`.
- **`graphql-handlers.ts`:** default `logGame: mockLogGameSuccess("game-logged-1", "AbCd…")`. Tests capture `body.query` in the handler closure to assert on the sent `requestId` and sides; MSW runs in the test process under testProxy.
- **New Route Handler `/api/users/search`:** it calls GraphQL server-side through `authQuery`, so the existing `searchUsers` mock serves it. Results need `viewerFollowsUser` and `userFollowsViewer` in `mockSearchUsersResponse`.

| Spec | Covers |
|---|---|
| `create-form-guard.spec.ts` (new, W2a-2) | on today's create form: dirty form + navbar link → "Discard this game?"; Keep Editing stays; Discard navigates; browser Back on a dirty form opens the dialog; a pristine form leaves without a dialog; typing then clearing leaves with one Back press (fails if `startDate` is not stable, Adv N1); on a pristine form that was clicked, Back then Forward does not bounce (Adv N7); the navbar search on a dirty form asks first |
| `time-zone-first-visit.spec.ts` (new, W2a-3) | §5.2: no cookie → hero time in UTC, then the viewer's zone after exactly one refresh; cookie set; a page without timed dates makes no refresh |
| `game-new.spec.ts` (update, W2a-18) | `/en/game` shows both choices, neither checked; each leads to its route; reload keeps the route; the back link returns to the choice; unauthenticated redirect for `/game`, `/game/plan`, `/game/log`; the plan form still renders at `/game/plan`; titles per route; E4 nudge appears for a past time (polite) and "Log It Instead" lands on `/game/log` with sport/format/date filled; plan form dirtied, Log It Instead, then Back lands on `/game` |
| `game-log.spec.ts` (new, W2a-14 to W2a-17) | happy path tennis singles with a guest and a score → lands on `/en/game/game-logged-1?t=…`, toast "Game saved", then Back lands on `/game`; Skip, No Score path; team game name-only side; Enter in a team name does not save; client errors (future date typed, empty singles side) with focus on the first; server `DUPLICATE_PLAYER` at `sides[1].players[0].userId` shown under that chip; `PlayerNotAddableError` per chip; rate limit message; network failure (`HttpResponse.error()`) keeps entries, then a retry sends the **same** `requestId` (captured); edits after a network failure, then a success whose `recordedAt` is old → "This game was already saved"; double click sends one mutation; Discard dialog on the back link and on browser Back with a dirty form, none when pristine; session ended → Sign In disarms the guard (no browser prompt) and the draft restores after return; a draft is offered on return after a reload, and a draft from another account is not; INVALID_TIME_ZONE shows the zone select; 320 px no horizontal scroll; 360 px Save bar never covers the focused caption or last score input; 44 × 44 targets |
| `game-detail-logged.spec.ts` (new, W2a-1, W2a-4 to W2a-8, W2a-17) | "Played Sunday, Nov 22, 2026 · Recorded by @dev" under `test.use({ timezoneId: "Pacific/Kiritimati" })` and `"America/Los_Angeles"` (same day, A6); no "12:00"; "No score recorded" for everyone, plus Add Score for the owner from W2a-17, with blank fields; Copy Link copies `/en/game/{id}?t=…` (clipboard stubbed), and with `writeText` rejecting opens the Share Link dialog with the URL; signed-out with `?t=` sees the game and its participants; without `?t=` redirected; signed-in without token → not-found; guests with "Guest"; Former player; Remove Me dialog copy, Cancel focused, then the toast; the organizer's removal dialog on a singles side and on a team; Add Players shows the P14 label; edit dialog on a logged game has no date field and two visibility options |
| `games-list.spec.ts`, feed and profile specs (extend) | a logged date-only card shows the date without relative wording and links with `?t=`; a no-score card shows the matchup, not 0–0 |
| notifications spec (extend #128's) | the AddedToGame item reads "… added you to a Tennis game on Nov 22" |

**Engine traps:**

- **Clipboard:** `grantPermissions(["clipboard-read"])` is Chromium-only. Stub `navigator.clipboard.writeText` with `page.addInitScript` on every engine and assert on the stub.
- **Native date and time inputs:** `fill("2026-11-22")` and `fill("18:30")` work on all three engines. Don't drive the picker UI. Manual testers: on iOS Safari the date wheel lets out-of-range days be picked; the L2 message then appears at once. That is expected (§5.3).
- **Time-zone cookie:** set by the base fixture; only `time-zone-first-visit.spec.ts` clears it.
- **WebKit:** gives a broken `<img>` a 0×0 box. Assert avatars by name text, not `toBeVisible()` on the image.
- **Browser-Back guard:** run on all three engines once before marking ready. Firefox and WebKit differ in `popstate` timing after `pushState`. Wait on the dialog's role, not on a timeout.
- **Time zones:** `timezoneId` must be set per `test.describe` with `test.use`, not per page.
- **Reduced motion:** `page.emulateMedia({ reducedMotion: "reduce" })` for the toast assertions and for one dialog (computed `animation-name` is `none`).
- **Full suite:** CI runs bare `npx playwright test` (three browsers). Chromium-only runs are the dev loop and are never called "the full suite".

---

## 17. Departures from the requirements and backend documents

| # | Departure | Why |
|---|---|---|
| D1 | Team sides take **0–50 players**. Doubles take **1–2 with guests counted**. The requirement says "up to today's team-size limits (guests don't count toward the limit)". | SDL `LogGameSideInput.players` and backend DC14 disagree with §5.1, and the SDL wins. The client's `SportFormatConfig` (15/6/53/2) is not used for logging. |
| D2 | "People the logger follows **or is followed by** come first" holds only within each page of results. | `searchUsers` boosts only accounts the viewer follows (+0.3). Followers are sorted first client-side within the page (§19). |
| D3 | E4 carries the **time** as well as the date. | The planned time is usually the real one, and it saves a step. Not carrying it costs one field. |
| D4 | `bestOf` is **always sent** for the set sports: today's default (tennis 3, pickleball 3, volleyball 5), raised to 5 when 4–5 sets or games are entered. The requirement says "today's defaults". | It keeps the logged sets editable in the score form, which is bounded by `bestOf`. A null `bestOf` reads back as best of 0 and makes every tennis set uneditable (Adv M7). The original reason, an INVALID_SCORE dead end, was wrong: the backend never checks sets against `bestOf`. |
| D5 | Native date and time inputs instead of the app's calendar popover. | Phone-first, accessible, and typed entry for L2. |
| D6 | Single scrolling page. | Requirement allows either. |
| D7 | L7's media panel arrives with build step 3. W2a lands on today's media section. | Build step 3 is client-only and separate (backend §10). |
| D8 | The P9 claim hint ships in W2b, not W2a. | The backend PR table puts it in W2b, where guest reuse makes the promise meaningful. |
| D9 | Signed-out link viewers of a **logged** game see its **participants** (read-only), and stats if the backend allows anonymous stats. Planned and live games keep hiding the list from signed-out viewers, as today. | S6 "anyone with the link can view it". Widening it to every game would be a privacy decision nobody asked for (Adv m3). |
| D10 | Server-rendered times follow the viewer's zone through a cookie, for **all** games. | Needed for A6. It also fixes existing pages that rendered times in the server's zone. |
| D11 | SIDE_EMPTY is shown as "Add a player to each side." for singles and doubles, and as the backend's "Give each side a name or add a player." for team formats. | §14 has both strings, and one server code. |
| D12 | DUPLICATE_PLAYER shows the requirement's "{name} is already in this game.", not the backend's "This person is already in this game.". On legacy add mutations without an index it shows "One of these people is already in this game.". | The name is known client-side on `logGame` (indexed path) but not on the legacy mutations. |
| D13 | New copy not in §16: rate limit, "We couldn't confirm you're signed in…", the time-zone select and its message, "Link copied", "Copy Link", the Share Link dialog, "This link no longer works…", "This account no longer exists…", "No players listed", "This side is full…", "One of these people…", "Players added", "Pick at least one person.", "Couldn't add players. Try again.", guest-name length, "This side has too many players. Remove one to continue.", "Remove a player to make room for yourself.", "Choose a sport.", "Choose a format.", "Enter a date.", "Enter a time.", "Pick a time on {date}.", the date range and zone descriptions, the search status lines, the announcements, the draft offer, "This game was already saved…", "This game was saved earlier, but you can no longer open it…", the organizer-removal descriptions, "Back to Create Game". The rotation warning comes from the backend follow-up. Every message that reports a problem names a next step, except P12's, which deliberately gives none (GL S15). | States the requirement doesn't cover. Content design may polish them. |
| D14 | C5's delete copy and C2 ship with W2c. | They belong to the edit and delete screen (backend W2c row). |
| D15 | "Add Players" for accounts on existing recorded games ships in W2a. Guests, sides and dates on existing games stay in W2c. | P14 is in W2a and needs a search over an existing game (Q7). |
| D16 | **On a recorded game, an organizer removing anyone always confirms**, in singles and in teams, with words true whether or not stats exist ("Any stats recorded for them…"; in singles, "Their side and its score will be removed…"). Requirement C3 says to confirm only when the person has stats, with "Their stats in this game will be deleted." | The client can't know reliably who has stats: five sports' stats lists are frozen at page load, so a player's own later stats would be deleted with no warning (Adv M8). Removing a singles side deletes the recorded result, and the guidelines require confirming every destructive action (GL M7). Owner question Q4. |
| D17 | Backend doc says "Copy Link builds `/game/{id}?t=`". The client builds `/{locale}/game/{id}?t=`. | next-intl routes are locale-prefixed. The unprefixed form would also redirect, so this is a clarification, not a change. |
| D18 | The people search uses `autoCapitalize="words"`. X3 says the search shouldn't auto-capitalise usernames. | Guests are typed into the same field and are names. Account search is a case-insensitive trigram match, so "Dev" still finds `@dev`, and no username is ever changed; X3's intent holds (GL C3). |
| D19 | X12's "unselectable dates are announced as unavailable" is met by the range stated in the field's description and by validation on change, not by the picker. L2's "the date picker cannot select" holds everywhere except iOS's wheel, where an out-of-range pick is refused at once. | Native date inputs don't announce unavailable days, and iOS ignores `min`/`max` (GL S7). The original design overstated this. |
| D20 | After a save whose outcome was unknown, if the user edited and the earlier save had gone through, the edits are **not** saved; the user is told plainly and offered the saved game. | The alternative risks a second game and second notifications (Q8). The entries stay on screen, so nothing typed is lost from view; requirement §14's "no failure loses what the user entered" holds for the form, not for the saved game. |
| D21 | The same game logged in two tabs is saved twice. | Each tab's form has its own `requestId`. Accepted like the other duplicates in requirements §18 (Adv M9). |
| D22 | The game page's media empty state keeps today's "No media yet" until build step 3. Requirements §14 asks for "No photos or videos yet" with **Add Photos & Videos**. | The media panel (D7) replaces that area; changing the key now would change every game for one release (GL C18). |
| D23 | The mobile tab bar is hidden on `/game/plan` and `/game/log` below `lg` (`max-lg:hidden`); the desktop tab row stays (Adv N3). | On phones it is fixed to the bottom and would cover the Save bar; a focused form with a back link and the top navbar is the usual pattern (Adv M5, GL M1). |

---

## 18. Alternatives considered

| Decision | Chosen | Alternative | Trade-off |
|---|---|---|---|
| Mode routing | `/game/plan`, `/game/log` | `/game?mode=log` | Query mode shares one page and bundle, and Back needs `router.push` with a param. Separate routes are simpler and split the bundles. |
| Flow layout | one page | stepper with 4 steps | A stepper fits more on a phone screen but needs per-step validation, focus moves (X6), and Back-within-flow. Errors from the server may point to a step the user left. |
| Date input | native | `Calendar` in `Popover` | The calendar matches the app's look but is slower on phones and needs typed entry added for L2. |
| Search transport | Route Handler | existing `searchUsers` server action | The action is one less file but is serialized with Save Game and can't be aborted. |
| Back guard | a history entry pushed on the first user input, plus drafts | drafts only (restore on return) | Drafts are built anyway and are the specified fallback (§11). Alone, they don't give E2's confirmation on Back. |
| Score fields | two new mobile layouts, plus shared schemas and builders, also used by Add Score on recorded games | reuse the six edit forms | The edit forms are table layouts that scroll horizontally at 320 px (X1), are tied to participant ids, and start at 0 (GL S18). |
| Score-field loading | static import | `next/dynamic` | Dynamic adds a round trip and a skeleton at the moment a phone user picks a sport; the components are small (Adv m10). |
| Organizer removal | always confirm on recorded games | confirm only when the page's stats lists show stats; or a stats query at click time | The page's lists are stale for five sports, so the inference misses real stats; a click-time query adds latency and still races a save in flight (Adv M8). |
| Save bar vs tab bar | hide the tab bar on the form routes | keep the tab bar and offset the Save bar above it | Offsetting needs the bar to follow the tab bar's scroll-driven hiding, and the two bars together take about 130 px of a 640 px screen (GL M1). |
| Replay detection | compare `recordedAt` with the send time, on the server | a backend `replayed` flag (B-11); compare the returned game's contents with the request | The flag is exact but doesn't exist yet. A content comparison needs most of the game selected and per-sport score comparison. |
| Unknown outcome then edits | keep the `requestId`, tell the user if the earlier version was saved | a new `requestId` once the user edits | A new id always saves the edits but can save the game twice and notify everyone twice (Q8). |
| Post-save URL | `?t=` | `/game/{id}` | Without `?t=`, a user copying from the address bar shares a link that doesn't open (Q1). |
| Server time zone on first visit | cookie + one refresh when the page has a timed date | a client `<LocalTime>` component that formats after mount | `<LocalTime>` removes the refresh but renders every timed date twice on every visit and needs a placeholder to avoid a hydration mismatch; the refresh happens once per browser (Adv M10). |

---

## 19. What the backend is missing or could improve

| # | Item | Exact change suggested | Blocking? |
|---|---|---|---|
| B-1 | Search ranks only followees first | `searchUsers` `WEIGHTED_SCORE_SQL` also adds the boost when `u` follows the viewer (join `follow f2 ON f2.follower_id = u.id AND f2.following_id = :currentUserId`) | no (client sorts within a page) |
| B-2 | Legacy add mutations' `InvalidInputError.field` has no index | `field: "userIds[2]"` for DUPLICATE_PLAYER and SIDE_SIZE on `addUsersToTeamInstance` / `addGameParticipants` | no |
| B-3 | (withdrawn) "this person has stats in this game" | not needed: the organizer's removal always confirms (§8.4) | — |
| B-4 | Anonymous stats with `shareTokens` unverified | confirm the stats queries accept unauthenticated callers with `shareTokens`; document it in `statistics.graphqls` | verify in W2a-4 |
| B-5 | `AddGuestToTeamInstanceResult` lacks `InvalidInputError`; no guest removal; no `guestId` | planned in B2b / B2c | W2b/W2c |
| B-6 | `UpdateGameInput.start` | planned B2c | W2c |
| B-7 | `pendingInvitationCount`, `recordGameResult`, `awaitingResult` | planned B3 | W3 |
| B-8 | `gameEvents` for link viewers | backend Q1 says reload only; no change requested | no |
| B-9 | `INVALID_TIME_ZONE` depends on the JDK's tzdb having the browser's zone (e.g. newer IANA ids) | keep the JDK current; consider accepting `ZoneId.of` aliases | no (the client offers a zone select, §5.3) |
| B-10 | (moved) the client's unchecked enums and raw object keys | client work, not backend: §24 | — |
| B-11 | `LogGameResponse` can't say whether this call saved the game or replayed an earlier save | `LogGameResponse.replayed: Boolean!` (true when the request id was already saved by this recorder) | no (the client infers it from `recordedAt`, §7.6; switch to the flag when it exists) |

---

## 20. Risks

| # | Risk | Mitigation |
|---|---|---|
| R1 | The browser-Back guard depends on Next's `popstate` handling of a copied history state, and on engines' `popstate` timing. A Next upgrade or engine difference could break Back. | The guard ships first, alone, on today's create form, with unit tests and a three-engine spec (W2a-2), before the flow depends on it. The entry is pushed only on user input, and `release` drops it before every programmatic leave (§11). The fallback is specified and is one constant away; taking it needs the owner's approval (§11, §23). |
| R2 | The tz cookie refresh causes one extra render on a viewer's first visit with a timed date on the page. A bad cookie could throw in `Intl`. | Validation against the runtime's zone list before use, falling back to UTC. `router.refresh()` only when the value differs and a timed date is on the page. Test fixtures set the cookie (§5.2). |
| R3 | `savedEarlier` compares two servers' clocks. | It is consulted only after an unknown outcome followed by edits. A backend clock behind the Next server by more than 2 s could report "already saved" for a fresh save (the user opens the game and sees the latest entries: confusing, not lossy); a backend clock ahead by more than the time the user took to edit could miss a replay. B-11 removes the inference. |
| R4 | Anonymous stats may be refused. | Verify (B-4). If refused, keep stats signed-in only and note it. |
| R5 | Moving the score schemas could change the edit forms' behaviour. | Pure move in its own PR (W2a-10): the forms' existing tests and new schema tests run before and after. No UI change in the edit forms. |
| R6 | The 60 s server clock-skew allowance against a device clock that is ahead. | The server message maps to the time field. The user picks an earlier time. |
| R7 | `?t=` in the URL can leak through `Referer`. | `referrer` metadata on game pages. Media links open cross-origin, where strict-origin strips the query. |
| R8 | A guest name typed into the search is shown to everyone who can see the game. | The P5 hint as the field's description. No other personal data is asked for. |
| R9 | Self-removal from a PRIVATE game leaves the user on a page they can no longer read. | No revalidation in `removeMe`. The client navigates first (§8.3). |
| R10 | A `router.push` added later to shared chrome would bypass the guard. | `confirmNavigation` is the one documented way (§11); the guard's spec covers the navbar search. |
| R11 | Hiding the tab bar on the form routes removes one-tap access to other sections while logging on phones (desktop keeps its tab row, Adv N3). | The back link and the top navbar remain, and leaving goes through the guard. |

---

## 21. Pull requests

**Before W2a-1:** client #128 is merged (schema synced with backend B2a-2c, `AddedToGameNotification` rendered with the `addedToGame` alias). W2a does not re-plan it.

Each PR leaves `main` working, includes its tests (with a `validateOperation` case for every selection it adds or changes), and goes through implementer, then simplifier, then the comment-sicko agent, then the reviewer before the next one starts. Sizes are estimated changed lines including tests; moved code counts twice (removed and added). The target is under about 1,000; nothing is planned over about 1,200. The first version's estimates were low (Adv m7); these are re-estimated from the file lists.

| PR | Contents | A user can now | Consumes from earlier PRs | Size |
|---|---|---|---|---|
| **W2a-1 Logged games display correctly** | types and selections (§4.1, §9.1, §9.4) at all six card sites, the detail page and the subscription, each validated; `game-date.ts`; cards: date-only, `<time>`, no-score matchup headline; hero "Played … · Recorded by" with the underlined link; score block "No score recorded" and the `bestOf` fallback (§7.3); reducer `scoreRecorded`; the AddedToGame date and title on top of #128; mock factory defaults | see games logged through the API with the right day, never "12:00 AM", "just now" or 0–0, and "Recorded by"; see the date in "added you" notifications; edit the score of an old planned tennis game again | #128 | ~1,050 |
| **W2a-2 Unsaved-changes guard** (on today's create form) | `use-unsaved-changes-guard.ts` (dirty via `useStore`, a **marked** entry pushed on user input, `release`, popstate pass-through only onto an unmarked entry so Forward never bounces, Adv N7), `navigation-guard.ts` (`confirmNavigation`), `DiscardChangesDialog`; wired into today's `CreateGameForm` at `/game`, whose defaults move into `useState` with a `startDate` created once and `dirty` compared against them (Adv N1), with re-render tests; `BackButton`'s button branch wrapped in `confirmNavigation` and its new `href` prop; navbar search wrapped; `create-form-guard.spec.ts` on three engines | leave a filled-in create form only after confirming "Discard this game?", by link, Back button, browser Back, search, reload or close | — | ~850 |
| **W2a-3 Viewer's time zone and reduced motion** | `time-zone.ts` (runtime-list validation), `TimeZoneSync` (refresh only with a timed date), `i18n/request.ts`, layout; `data-tz-sensitive` on timed `<time>`; base fixture sets `tz`; `playwright.config.ts` `use: { timezoneId: "UTC" }` (Adv N6); `time-zone-first-visit.spec.ts`; reduced motion for toast, `Skeleton`, dialogs and popups; `--destructive-foreground` | see every server-rendered time in their own zone (one refresh on a first visit, §5.2); use the app without motion when they ask for less | `formatGameDate` and the hero/cards (W2a-1) | ~550 |
| **W2a-4 Game page for link viewers** | `game-links.ts`; `?t=` parsing; `load-game.ts` (stats moved out of the page, one `me`+`game` document with a `game`-only retry when `me` fails (Adv N5), one stats document per sport, `shareTokens`) with `React.cache`; metadata `robots`/`referrer`; subscription gating; media load-more with a validated token and "This link no longer works"; read-only participants for signed-out viewers of logged games; verify anonymous stats (B-4) | open an "Anyone with the link" game from a `?t=` link, signed in or out, and page through its media | W2a-1's fields | ~1,100 |
| **W2a-5 Copy Link, card links and editing recorded games** | `CopyGameLinkButton` with `ShareLinkDialog` fallback; `gameHref` on every card and in the URL after a token change; `update-game-form` recorded and logged branches, two visibility options with descriptions by `aria-describedby` and the polite rotation warning; `updateGame` selects `InvalidInputError` | share a logged game with Copy Link (or copy it by hand when the clipboard fails); open logged games from the feed and profiles; edit a logged game's caption, location and visibility without the form breaking | `gameHref`, `parseShareToken` (W2a-4) | ~850 |
| **W2a-6 Participants on recorded games** | guests in singles and team rosters with "Guest", wrapped names; `getParticipantName` suffix; Remove Me (T3/T4) with `removeMe` (wire schema, per-union selections, already-gone as done) and its navigation; the organizer's removal dialog, always on recorded games; hoisted dialogs; dialog rules (§8.6); focus targets (§7.10); remove `aria-label`s; ST5 copy; "No players listed"; team-card destructive button fix | remove themselves from a game they were tagged in; as organizer, remove someone with a confirmation; see guests labelled everywhere | W2a-1's fields, W2a-4's `gameHref` for the post-removal landing | ~950 |
| **W2a-7 People search** | `/api/users/search` (session, Zod, `profilePicture`, `no-store`); `ComboboxStatus` export; `useAnnouncer`; `PlayerSearch` (autoHighlight, Enter rules, status line, no trigger, wrapped rows, P14 items) with unit tests. No screen uses it yet. | nothing visible yet (a component and a route used by W2a-8 and W2a-12); the route is session-protected | — | ~700 |
| **W2a-8 Add Players on recorded games** | `AddPlayersDialog` (capped picks, Add always enabled, sized for phones, title focus on touch); `addPlayersToSide` (wire schema, one error list per union); `participant-errors.ts`; P14 label; focus after a full side | as organizer, add a forgotten friend to a logged game; see "{name} removed themselves from this game." for someone who left | `PlayerSearch`, announcer (W2a-7); dialog rules and hoisting (W2a-6) | ~650 |
| **W2a-9 `logGame` action and its input** | `types/log-game.ts`; `LOG_*` limits and `getLogSideRule`; `request-id.ts`; `buildSportMetadataInput` extracted from `createGame`; `score-wire-schema.ts`; `log-game-wire-schema.ts`; `build-log-game-input.ts`; `best-of.ts`; `log-actions.ts` with `savedEarlier` and the `invalidTimeZone` failure (Adv N4); unit tests only | nothing visible yet (no route) | — | ~1,000 |
| **W2a-10 Shared score rules** | `score-schemas.ts` and `score-metadata.ts` (`toScoreInputs`) moved out of the six score forms, which import them unchanged; `updateParticipantScores` wire schema | nothing changes for users (pure move, plus a stricter score action) | `score-wire-schema.ts` (W2a-9) | ~800 |
| **W2a-11 Log form rules** | `log-game-schema.ts` (no score part yet) with `sameLogValues` and the draft schema; `log-game-errors.ts` with the focus-target function; unit tests only | nothing visible yet | `LogGameFailure`, `buildLogGameActionInput`'s `playerKeyAt` (W2a-9) | ~650 |
| **W2a-12 Log form sides** | `SideEditor` (fieldset, legend), `PlayerChip`, `SidesSection` (Swap Sides, "I didn't play"), format-change rules, announcements, focus after picks and removals; component tests | nothing visible yet (components used by W2a-14) | `PlayerSearch`, announcer (W2a-7); side rules (W2a-9); the schema (W2a-11) | ~650 |
| **W2a-13 Log form sections** | `SportSection` (radio cards, `aria-required`), `WhenSection` (native date and time, client-derived `min`/`max`, range and zone descriptions, on-change checks, the zone select used for `INVALID_TIME_ZONE` and `invalidTimeZone`), `VisibilitySection`, `SaveBar` (pending state, `focusableWhenDisabled`); their strings; component tests | nothing visible yet (components used by W2a-14) | the schema (W2a-11), `time-zone.ts` (W2a-3) | ~750 |
| **W2a-14 Log form route** (unlinked) | `/game/log` page, `loading.tsx`, title; `LogGameForm` assembling the sections and sides, with its defaults in state and `resetDefaults` for the local-date correction (Adv N1); Enter rule; dirty state and the guard with `release` on save; read-only while saving; success and definite-failure handling (§7.4 mapping, focus); tab bar `max-lg:hidden` and FAB hidden on the form routes (Adv N3); scroll padding; `log-game-form.test.tsx` (all but the unknown-outcome cases); `game-log.spec.ts` (no-score paths) with its fixtures | nobody is sent there yet. Reached directly by URL, a signed-in user can log a game without a score, safely: session checked on the page and in the action, the guard armed, nothing covering Save on phones, Enter never submits, retries keep the same `requestId` so they never duplicate, server rate limit and block checks apply. Until W2a-15, an unknown outcome shows "Couldn't save… Try again." and a retry after edits lands on whichever version was saved; until W2a-16, a session that ends mid-form shows the message without Sign In, with the entries still on screen | the action (W2a-9), rules (W2a-11), sides (W2a-12), sections (W2a-13), guard (W2a-2), time zone (W2a-3) | ~1,000 |
| **W2a-15 Unknown outcomes** | `unknownOutcomeValues`; the `savedEarlier` comparison; `SavedEarlierAlert` with **Open Saved Game**; the snapshot kept on `unauthorized`, `badRequest` and `invalidTimeZone` and cleared only on union errors; FORBIDDEN → `savedNotReadable` and a new `requestId` (Adv N2); the unknown-outcome cases of `log-game-form.test.tsx` and two `game-log.spec.ts` cases | after a save whose answer was lost and then edits, be told plainly when the earlier version is the saved one and open it; never loop on a FORBIDDEN replay | the route (W2a-14), `savedEarlier` (W2a-9) | ~450 |
| **W2a-16 Drafts and sign-in** | `game-draft.ts` (account-bound, versioned, per mode, carrying `unknownOutcomeValues`); writes on change; the restore offer with `resetDefaults` (Adv N1); `?restore=1`; Sign In that disarms the guard; `clearGameDrafts` on sign-out; restore tests that assert the values after a re-render | sign in again after a session ends without losing the game being logged; get entries back after a reload or a Back the guard couldn't stop | the form (W2a-14), unknown outcomes (W2a-15), the draft schema (W2a-11), the guard (W2a-2) | ~700 |
| **W2a-17 Score, caption and location** | `ScoreSection` with Skip, No Score and the per-shape score; `TotalsScoreFields`, `SetsScoreFields` (static, labelled, ordered); score rules in the client schema; caption (non-live counter, threshold announcements) and location; `RecordedScoreForm` and **Add Score** on recorded games, starting blank | log a game with its final score, caption and location; add the score later to a game logged without one | score rules (W2a-10), `best-of.ts` (W2a-9), the form (W2a-14) | ~1,050 |
| **W2a-18 Create-page choice** (exposes the flow) | `/game` choice cards; `/game/plan`; no nested `<main>`; titles; back links; E4 nudge (polite, a `Link` with `release`); prefill on `/game/log`; profile E3; `game-new.spec.ts` | choose Plan a Game or Log a Game You Played from every "Create Game" entry; switch from a past-dated plan to the log form; log from the profile's empty history | everything above | ~750 |

**W2a-13's honest size (Adv N8).** The first version's single "log form route" PR held the page, `LogGameForm`, four sections, the Enter rule, the guard wiring, read-only saving, the unknown-outcome logic and `SavedEarlierAlert`, the chrome changes, strings, the long form test and the spec: realistically 1,500–1,900 lines, not ~1,000. Moving only the unknown-outcome work out would still leave about 1,300, over the ~1,200 limit, so the sections (with their component tests) also became their own PR, W2a-13, and the route is W2a-14 at about 1,000. Each later PR moved up by two.

**Why this order:**

- **W2a-1 first.** Logged games already exist through the API, so it fixes live display bugs.
- **W2a-2 next, alone.** The guard is the riskiest piece (R1). Proving it on today's form, on three engines, settles whether the fallback is needed before the flow depends on it (Adv m7).
- **W2a-3 before the flow specs multiply,** so every later spec runs with the `tz` cookie set and no stray refresh.
- **W2a-4 and W2a-5** fix access for link viewers and give sharing.
- **W2a-6 to W2a-8** give tagged people their exit (Remove Me) and organizers their corrections before the app starts tagging people at scale.
- **W2a-9 to W2a-17** build the flow behind an unlinked route, pure layers first.
- **W2a-18 last,** because it exposes the flow.

The first version's W2a-5 ("save a game", ~1,000) was realistically 1,800–2,500 lines; it is now W2a-9 and W2a-11 to W2a-16.

**Later work attaches at these points:**

- **W2b:** `PlayerSearch` (guest group), `LogPlayer.guest.guestId`, the P9 hint, the "added you" note reusing `RemoveMeDialog`.
- **W2c:** `update-game-form` recorded branch (§10.4), `WhenSection`, `SideEditor`, `AddPlayersDialog` guests, C2/C5.
- **W3:** `LogGameForm mode="record"` (§7.9) and Discover's `awaitingResult`.
- **W4:** `formatGameDate` `"cardRelative"` (§5.1).

---

## 22. Questions for the owner

Only product choices are asked here. Two questions of the first version are now decisions: team sides take up to 50 players because the SDL says so (§7.7, D1), and best-of is always sent and derived from the sets entered (§7.3, D4). The first version's Q3 (how Back behaves) is a technical decision: the history-entry guard is built (§11). If it proves unreliable on an engine, taking the specified fallback changes E2's behaviour, and that needs the owner's approval at that time.

| # | Question | Recommendation | Cost of the alternative |
|---|---|---|---|
| Q1 | After saving, land on `/game/{id}?t=…` so the address bar is a working share link? | **Yes.** | Without it, copying the address bar shares a link that opens "not available" for everyone else; only Copy Link would work. |
| Q2 | Show a **logged** game's players (read-only), and its stats if the backend allows, to signed-out viewers who opened it from its link? Planned and live games keep hiding players from signed-out viewers, as today. | **Yes**: S6 says anyone with the link can view it, and a team score without names means little. | Signed-out link viewers see a score with no names on team games. |
| Q3 | (Retired: see the paragraph above.) | — | — |
| Q4 | **Always confirm when an organizer removes someone from a logged game?** Requirement C3 confirms only when the person has stats. | **Yes**, in singles and in teams (D16). The client can't reliably tell who has stats, and in singles the removal also deletes the recorded score. | Keeping C3 as written means some removals delete stats or a score with no warning. |
| Q5 | Should Copy Link exist on planned games too? | **Not in W2a**; logged games only, where the link is the product. | Small; it can be added later with a plain URL. |
| Q6 | Carry the time, not only the date, from the past-date nudge? | **Yes** (D3). | Users re-enter a time they already gave. |
| Q7 | Ship "Add Players" (accounts only) on existing recorded games in W2a, ahead of W2c's full edit? | **Yes** (D15): a forgotten friend is the most common correction, and the P14 label has a place to appear. This is a product choice, not a dependency: P14's label is only needed once a search over an existing game exists. | A forgotten friend can't be added until W2c, and P14 moves to W2c. |
| Q8 | **After a save whose outcome was unknown, the user edits and saves again.** Keep the same request id (the earlier save, if it went through, wins and the user is told and sent to fix it on the game page), or use a new id (the edits are always saved, but possibly as a second game, with a second round of "added you" notifications)? | **Keep the id** (D20, §7.6). | A new id can create two games for one match and notify everyone twice; the user must then find and delete one. |

---

## 23. The three decisions I'm least sure of

1. **The browser-Back guard (§11, R1).** It relies on Next treating a copied history state as a no-op, on each engine's `popstate` timing, and on pushing the entry only from user input so Chromium's history intervention doesn't skip it. It ships alone in W2a-2 with a three-engine spec, so a failure shows up before the flow depends on it, but a later Next or engine change could still break it. The fallback is specified and one constant away. The re-check added a second dependency under the same guard: its dirty state and the draft restore rely on TanStack Form's `update` doing nothing when the props' defaults deep-equal the ones `reset` installed (§7.2, Adv N1). That is verified in 1.28.0 and pinned by re-render tests in W2a-2, W2a-14 and W2a-16, but a TanStack upgrade that changes `update` would break restore and arming silently without those tests.
2. **Detecting a replayed save (§7.6).** `savedEarlier` infers a replay from two servers' clocks with a 2 s margin, and the user-facing choice that depends on it (keep the id after edits, Q8) trades a possibly stale saved game for never having two. Until the backend adds a `replayed` flag (B-11), a large clock skew between the Next server and the backend could misjudge it; in the common case (no edits) the inference isn't consulted at all.
3. **Two score editors on recorded games until W2c (§9.3).** Add Score uses the new stacked fields (mobile-friendly, starting blank), while the pencil on an existing score keeps today's per-sport table form (horizontal scroll at 320 px). Reusing the table for Add Score was rejected (GL S18), and replacing the pencil's form belongs to W2c, so for a while the same game page has two editors that look different.

---

## 24. Found, not fixed

Each item is real, verified in code, and outside W2a's scope. Each is a small, separate pull request.

| Item | Where | Proposed fix |
|---|---|---|
| Client strings wrapped in `EnumType` without checks, and client objects passed into `__args` (object keys are emitted raw by `json-to-graphql-query`) | `src/app/[locale]/game/actions.ts` (`createGame` lines 61, 94, 128, 132; `updateGame` 186–250; `loadMoreGames` 476, 479, 524, 525); `participant-actions.ts:142` (`updateGameParticipant` passes `input.metadata` raw); `create-game-form` uses `selectedSportType in SportType`, which accepts `"toString"` | One PR: Zod wire schemas with `z.enum` for every enum and strict objects for every input that reaches `__args`, mirroring W2a's new actions (§7.3). W2a's own actions never spread client objects (Adv m1). `updateParticipantScores` is already fixed in W2a-10. |
| `viewport-fit=cover` is not set, so `env(safe-area-inset-bottom)` is 0 for the tab bar, the toast viewport and the new Save bar | `src/app/[locale]/layout.tsx` viewport export | Verify on an iPhone; if the home indicator overlaps, set `viewportFit: "cover"` and add insets to every fixed or sticky bottom element (GL C7). |
| `transition-all` on every button and badge | `button-variants.ts`, `badge.tsx` | Name the transitioned properties (GL C12). |
| The pencil's score form on recorded games scrolls horizontally at 320 px | the six `scoreboard/*-score-form.tsx` | Replaced by the stacked fields in W2c (§23 item 3). |
| `getAuthHeaders` returns `{}` on a transient token failure, so any authenticated action can report "session ended" when the session is fine | `src/lib/graphql-request.ts:83-89` | Distinguish "no session" from "token refresh failed" app-wide. W2a's copy already avoids claiming certainty ("We couldn't confirm you're signed in…"). |
| Straight apostrophes in existing message strings | `messages/en.json` | The cleanup requirements §16 asks for, separately. |

---

## 25. Review response

One row per finding, numbered as in `design-adversarial-review.md` (Adv) and `design-guidelines-review.md` (GL).

### Adversarial review

| Finding | Response | Reason or evidence | Sections changed |
|---|---|---|---|
| Adv C1 wider error selection breaks score saves | **Accepted** | Verified: `UpdateGameParticipant(s)Result` have no `UserNotFoundError` member, so a shared list fails validation. Each union now gets its own list, with a `validateOperation` test per changed action. The "wider selection" was dropped entirely: `errorFragment` already returns the messages. | §7.3, §8.5, §16 |
| Adv C2 "added you" notification has no PR and an invalid selection | **Accepted, closed by #128** | Client #128 renders `AddedToGameNotification` with the `addedToGame` alias. W2a-1 adds the date and the requirement's title on top. | Status, §5.1, §21 |
| Adv M1 no schema sync, no selection test | **Accepted, closed by #128** | #128 syncs the schema to B2a-2c. Every selection W2a adds or changes gets a `validateOperation` test, and no response name is both nullable and non-null. | §4, §16, §21 |
| Adv M2 guard never arms / arms on untouched forms | **Accepted, with a different fix** | Dirty is derived with `useStore` and a value comparison; programmatic values go through `resetDefaults` (defaults in state plus `form.reset`, corrected after the re-check's N1). The suggested lazy `useState` for the local date was not used: it causes a hydration mismatch; an effect plus `resetDefaults` does the same job. | §7.2, §11 |
| Adv M3 history entry and `router.replace`, activation | **Accepted** | Entry pushed only from user input; `release()` before every programmatic leave; fallback fully specified. | §11, §7.6, §2 |
| Adv M4 Back button and navbar search bypass the guard | **Accepted** | Verified `back-button.tsx` is a `<button>`. The form's back control is a link; `BackButton` wraps its navigation in `confirmNavigation`; the navbar and mobile search use `confirmNavigation`. | §2, §11 |
| Adv M5 Save bar under the tab bar; FAB covers it | **Accepted** | Tab bar and FAB hidden on form routes (D23); the FAB change moves into the PR that adds a form route. | §2, §7.1, §13, §21 |
| Adv M6 Enter submits the form | **Accepted** | Enter in a text field never submits; in the search it picks the highlighted option or adds a guest. | §7.1, §8.1 |
| Adv M7 null `bestOf` reads back as 0 | **Accepted** | Verified: `TennisGameMetadata.bestOf` is `Int!` and the converter returns 0 for null. `bestOf` is always sent (D4); the score block treats null or 0 as the sport default, bounded by the saved sets. | §7.3, §9.3, D4 |
| Adv M8 "who has stats" is stale | **Accepted** | Organizer removal on recorded games always confirms, with words true either way (D16, Q4). | §8.4, D16, Q4 |
| Adv M9 edits after an unknown outcome dropped; two tabs | **Accepted** | SDL verified: a repeat returns the first game and nothing says it was a replay. The design now tells the user plainly and offers the saved game; two tabs save twice (D21); B-11 asks for a `replayed` flag; Q8. | §7.6, D20, D21, §19, Q8 |
| Adv M10 time-zone refresh in every test and for first-time viewers | **Accepted** | Base fixture sets the `tz` cookie; one first-visit spec; refresh only when a timed date is on the page; the first-visit cost is stated; the cookie is validated against the runtime's zone list. The `<LocalTime>` client component suggested as an alternative was not taken (§18): it would render every time twice. | §5.2, §16 |
| Adv m1 enums and raw object keys | **Accepted for W2a's actions; existing actions in §24** | Every new or changed action has a strict wire schema with `z.enum`; existing `createGame`/`updateGame`/`loadMoreGames`/`updateGameParticipant` are a separate PR. | §7.3, §8.3, §8.5, §24 |
| Adv m2 draft bound to account, versioned, Sign In prompt | **Accepted** | Versioned, account-bound, per mode; cleared on sign-out and on save; Sign In disarms the guard. | §7.6, §7.5 |
| Adv m3 misfiled departures and questions | **Accepted** | D9 limited to logged games; old Q8 and Q9 are decisions; the unknown-outcome trade-off is Q8. | §9.3, §17, §22 |
| Adv m4 dead token after rotation | **Accepted** | `router.replace` on a token change; "This link no longer works" on load-more. | §6, §9 |
| Adv m5 error-mapping gaps | **Accepted** | Unknown `__typename` → `saveFailed`; Remove Me's already-gone errors are success; INVALID_TIME_ZONE offers a zone select. | §7.4, §8.3, §5.3 |
| Adv m6 date limits from cookie zone; Node-dependent test | **Accepted** | `min`/`max` derived on the client; zone validated against `Intl.supportedValuesOf("timeZone")` plus `UTC`. | §5.2, §5.3, §16 |
| Adv m7 sizes low; order by risk | **Accepted** | Re-cut into 16 PRs, then 18 after the re-check's N8; each is under ~1,100; guard proved first on the create form. W2a-0 is #128. | §21 |
| Adv m8 two fetches could be one | **Accepted** | `me` in the game document; one stats document per sport. | §9.2 |
| Adv m9 search and Add Players gaps | **Accepted** | `profilePicture` selected in the route; singles picks capped; token pattern `{22}`. | §8.1, §8.5, §6 |
| Adv m10 dynamic score fields | **Accepted** | Static imports. | §7.2 |
| Adv m11 Remove Me dialog unmounts on live update | **Accepted** | Dialogs hoisted to list level; role and token captured before the action. | §8.3, §8.6 |

### Web Interface Guidelines review

| Finding | Response | Reason or evidence | Sections changed |
|---|---|---|---|
| GL M1 Save bar under tab bar | **Accepted, one sub-claim rejected** | Tab bar hidden on form routes; `scroll-padding-bottom`. Rejected: the body's `pb-16` does not lift a sticky bar by 64 px; `sticky bottom-0` is relative to the viewport, so the bar sits under the fixed tab bar, not above it. | §7.1, §13, D23 |
| GL M2 Back control is a `<button>` | **Accepted** | "Back to Create Game" link on the form routes; `BackButton`'s button branch uses `confirmNavigation`. | §2, §11 |
| GL M3 each `FieldError` is an alert | **Accepted** | Requirement X14 wins: errors tied by `aria-describedby`, not live; at most one `role="alert"`. Each `FieldError` is passed `role={undefined}`, which works because it spreads its props after its own `role`. | §7.4, §13 |
| GL M4 focus lost when a control disappears | **Accepted** | Focus-target table. | §7.10 |
| GL M5 icon size is 36 px | **Accepted** | Requirement X2 wins: `size="icon" min-h-11 min-w-11`, Playwright size checks. | §13 |
| GL M6 Copy Link has no fallback | **Accepted** | `ShareLinkDialog` for copying by hand. | §6 |
| GL M7 singles removal deletes a score unconfirmed | **Accepted** | Always confirm on recorded games (D16, Q4). | §8.4 |
| GL S1 search status rows | **Accepted** | `ComboboxStatus` line, polite. | §8.1 |
| GL S2 add, remove, swap not announced | **Accepted** | `useAnnouncer`. | §7.1 |
| GL S3 duplicate "Add Players" label; Swap in two places | **Accepted** | Each side is a fieldset with a "Side 1"/"Side 2" legend that names its search and team-name fields; Swap Sides sits between the sides in DOM and layout. | §7.1, §13 |
| GL S4 focus targets for non-input errors; stale errors | **Accepted** | Focus-target function; errors re-validated on change. | §7.4, §7.2 |
| GL S5 score fields unnamed; sport change clears score | **Accepted** | Labels and order; sport change announced and per-shape score kept. | §7.1, §7.5 |
| GL S6 disabled Save drops focus | **Accepted** | `focusableWhenDisabled`; read-only while saving. | §7.6, §7.2 |
| GL S7 native date inputs overstated | **Accepted** | X12 claim corrected (D19). | §5.3, §13, D19 |
| GL S8 dialog focus, errors, sizing | **Accepted** | Dialog rules. | §8.6 |
| GL S9 three gaps in the Back guard | **Accepted** | Pass-through when clean; release; Sign In disarms. | §11 |
| GL S10 reduced motion only on toast | **Accepted** | Skeleton, dialogs, popups, spinners. | §9.4, §13 |
| GL S11 caption counter live on every key | **Accepted** | Non-live counter; threshold announcements. | §7.1 |
| GL S12 names only in `title` | **Accepted** | Wrapped names, `line-clamp-2`; `truncate` only behind a link. | §13 |
| GL S13 landmarks and titles | **Accepted** | No nested `<main>`; page titles. | §2 |
| GL S14 nudge assertive; switch is a button | **Accepted** | Polite status; a `Link` with `release`. | §2 |
| GL S15 errors with no next step | **Accepted** | Every message names a step except P12's (deliberate). | §14, D13 |
| GL S16 "Recorded by" link by colour only | **Accepted** | Underlined. | §9.3, §13 |
| GL S17 Enter in search; unlabelled chevron | **Accepted** | Enter rules; no trigger (`showTrigger={false}`). | §8.1 |
| GL S18 Add Score reuses table forms | **Accepted** | Add Score uses the stacked fields; the pencil stays until W2c (§23, §24). | §9.3 |
| GL C1 Title Case and person | **Partly accepted** | Back label is "Back to Create Game". "Final score" and the guest option keep the requirement's wording, which wins. | §2, §14 |
| GL C2 `<time>` and zone names | **Accepted** | `<time>` on cards and hero; `timeZoneName` on timed games. | §5.1 |
| GL C3 capitals for guest names | **Accepted as a departure** | `autoCapitalize="words"` (D18); search is case-insensitive, so X3's intent holds. Not an owner question. | §8.1, D18 |
| GL C4 avatar initials in names | **Accepted** | Avatars `aria-hidden` in options and chips. | §8.1 |
| GL C5 "Remove You" | **Accepted** | The self chip has no remove control; "I didn't play" does that job. | §7.1 |
| GL C6 choice-card links | **Accepted** | Title is the name, description by `aria-describedby`, hover state, H2 per card. | §2 |
| GL C7 safe areas | **Partly accepted** | Tailwind v4 syntax fixed; `viewport-fit=cover` is app-wide (§24). | §7.1, §24 |
| GL C8 separators, non-breaking spaces | **Accepted** | `aria-hidden` dots; non-breaking spaces in "Side 1" etc. | §14 |
| GL C9 error count in the form alert | **Rejected** | It would make the form `Alert` appear for field errors, conflicting with the one-alert rule (X14); focusing the first error is enough. | — |
| GL C10 visibility radio descriptions | **Accepted** | `aria-describedby`; rotation warning polite. | §10 |
| GL C11 Add Players focus on phones | **Accepted** | Title focused on coarse pointers. | §8.5 |
| GL C12 `transition-all` | **Rejected for W2a** | Out of scope; existing components (§24). | §24 |
| GL C13 loading | **Accepted (status)** | Hidden "Loading…" status. The skeleton height point is moot: score fields are static (Adv m10). | §12 |
| GL C14 source of truth for copy | **Accepted** | §14 is the source of truth. | §7.4 |
| GL C15 input attributes | **Accepted** | Meaningful `name`s; `aria-required`. | §13 |
| GL C16 native share | **Rejected** | A new surface outside the requirement; `ShareLinkDialog` already covers clipboard failures. | — |
| GL C17 sport grid breakpoint | **Accepted** | `grid-cols-2 min-[360px]:grid-cols-3`. | §13 |
| GL C18 media empty copy | **Accepted as a departure** | Keep "No media yet" until the media panel (D22). | D22 |
| GL C19 blur validation | **Accepted** | Blur validation runs only when the field is dirty. | §7.2 |
| GL C20 guest count label | **Deferred to W2b** | The label arrives with guest suggestions. | — |

### Adversarial re-check (new findings)

| Finding | Response | Reason or evidence | Sections changed |
|---|---|---|---|
| Adv N1 `form.reset` undone by `formApi.update(opts)` on the next render | **Accepted, the adversary's fix** | Verified in TanStack Form 1.28.0: `useForm` calls `update(opts)` in a layout effect after every render (`react-form/dist/esm/useForm.js:58-60`); `update` replaces `this.options` (`form-core/dist/esm/FormApi.js:96`), dropping the defaults `reset` set (`:128-132`), and writes the props' defaults back into an untouched form when they differ by deep compare (`:100, :110-111`). `reset`'s only option, `keepDefaultValues`, does the opposite, so the library has no simpler supported way. Defaults now live in `useState`; `resetDefaults` calls `setDefaults` and `form.reset` together; `dirty` compares against the state; the create form's `startDate` is created once; tests assert values after a re-render. | §5.3, §7.2, §7.6, §11, §16, §21 (W2a-2, W2a-14, W2a-16), §23 |
| Adv N2 UNAUTHORIZED/BAD_REQUEST prove nothing; FORBIDDEN proves a save | **Accepted** | `plan-B2a-1.md:46, :232` (refused before the service), `:613-614` (FORBIDDEN from the replay). Snapshot cleared only on union errors; FORBIDDEN → `savedNotReadable` and a new id; key added. | §4, §7.4, §7.6, §14, §16, §21 (W2a-15) |
| Adv N3 hiding the tab bar removes desktop navigation | **Accepted** | `tab-bar.tsx` is the desktop section row at `lg`. The tab bar gets `max-lg:hidden` on form routes; the FAB is already `lg:hidden`, so returning false from `isFabPage` has the same effect. | §2, §3, §9.4, D23, R11, §21 (W2a-14) |
| Adv N4 zone accepted by the browser, refused by Node | **Accepted** | The action returns `invalidTimeZone`, mapped to the zone select like `INVALID_TIME_ZONE`. | §4, §7.3, §7.4, §16, §21 (W2a-9) |
| Adv N5 a failed `me` loses the game | **Accepted** | `me: CurrentUser!` nulls `data`; `getGamePage` retries `game` only and treats the viewer as signed out for that render. | §9.2, §21 (W2a-4) |
| Adv N6 fixture `tz="UTC"` vs a non-UTC host | **Accepted** | `playwright.config.ts` `use: { timezoneId: "UTC" }` in W2a-3. | §5.2, §16, §21 (W2a-3) |
| Adv N7 clean-form pass-through bounces Forward | **Accepted** | The pushed entry is marked `__pgGuard`; pass-through only onto an unmarked same-URL entry; tests for Forward. | §11, §16, §21 (W2a-2) |
| Adv N8 W2a-13 estimated low | **Accepted, split further** | Moving only the unknown-outcome work left about 1,300 lines, so the sections became W2a-13 (~750), the route W2a-14 (~1,000), and unknown outcomes W2a-15 (~450); later PRs moved up by two. | §0, §7.6, §21 |
