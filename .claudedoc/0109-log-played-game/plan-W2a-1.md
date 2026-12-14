# 0109 Web client W2a-1: Logged games display correctly — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Games that were logged after they were played (through the API since backend B2a-1 and B2a-2) display correctly everywhere they already appear.

After this PR a user:
- sees a date-only logged game with its calendar day on every card and on its page, the same day in every time zone, and never "12:00 AM", "just now" or "x hours ago";
- sees a logged game saved without a score as a matchup ("Alice vs Bob") with "No score recorded", never 0–0;
- sees "Played Sunday, Nov 22, 2026 · Recorded by @dev" on a recorded game's page;
- sees the date played in the "added you to a game" notification, titled "Added to a Game";
- can edit the score of an old planned tennis game again (its stored `bestOf` reads back as 0 today, which refuses every set).

**Not in this PR** (each belongs to a later W2a pull request; do not drift into them):
- share links: `gameHref`, `?t=` on cards and notifications, `parseShareToken`, Copy Link (W2a-4, W2a-5). This PR **selects** `shareToken` but nothing reads it yet;
- the viewer's time zone cookie, `TimeZoneSync`, `data-tz-sensitive` (W2a-3);
- `isRecorded` / `isLogged` helpers, the edit form's recorded and logged branches (W2a-5);
- `selfRemovedUsers` (W2a-8; see Design correction DC1), guests, Remove Me, organizer removal (W2a-6 to W2a-8);
- **Add Score** on a game without a score (W2a-15), the `game.scoreboard.addScore` key;
- the create-page choice, the log flow, drafts, the unsaved-changes guard (W2a-2, W2a-9 to W2a-16).

**Architecture:**
- The data layer comes first (Task 1): new response fields in the types, one shared selection constant `gameRecordingFields` spread into all six card selections, the detail selection moved out of the page file so a test can validate it, and the game subscription and reducer carrying `scoreRecorded`.
- `src/lib/game-date.ts` (Task 2) is the one place that turns `startDate` / `startDay` into text. A date-only game is formatted from its calendar day with `timeZone: "UTC"`, so every viewer sees the same day. Cards, the hero and the notification call it.
- The score block (Task 4) shows the matchup and "No score recorded" when `scoreRecorded` is false, and gives the per-sport score forms a usable `bestOf`.

**Tech stack:** Next.js 16.1.6 (App Router), React 19, TypeScript strict, next-intl 4.8.2, json-to-graphql-query, Vitest 4.0.18 + Testing Library (jsdom, `fireEvent`), Playwright with Next `testProxy` + MSW.

**Spec:**
- `.claudedoc/0109-log-played-game/design.md` (this folder): §0, §21 row W2a-1, §4.1, §5.1, §7.3 (only "Old games with a null `bestOf`"), §9.1, §9.3 (hero date line, score block rows), §9.4, §12–§14 (the W2a-1 parts), §16 (the W2a-1 tests), §17, §24.
- `requirements.md` (same folder): A3, A6, L3, L4, O5, D17, S1, S8, T1, X10, and §16 copy ("Played {date} · Recorded by @{username}", "No score recorded", "Added to a Game").
- Every file and line reference below was read in `/home/kevinlee/workspace/playground/playground-web-client-sync210` (`main` plus open PR #128, commits `e365539` and `2fabeb9`). After `main` (with #128) is merged into the W2a branch, the same paths apply. Locate code by name; line numbers are hints.

## Global Constraints

- **Worktree and branch.**
  - Worktree: `/home/kevinlee/workspace/playground/playground-web-client-w2a`, branch `feat/0109-w2a-log-a-game`.
  - Precondition: `main` with #128 has been merged into the branch by the controller before Task 1 (Task 1 Step 0 checks; it never merges).
  - Every command starts with `cd /home/kevinlee/workspace/playground/playground-web-client-w2a &&`. A subagent's shell starts in another directory and resets between calls.
  - Logs go to `/home/kevinlee/workspace/playground/playground-web-client-w2a/.superpowers/sdd/w2a/` (git-ignored by `.superpowers/sdd/.gitignore`). Name them `t<N>-red.log`, `t<N>-green.log`, `t<N>-pw-red.log`, `t<N>-pw-green.log`.
  - Diff base: `.superpowers/sdd/w2a/base-w2a1.txt`, written in Task 1 Step 0.
- **Skills.** Before writing code, load `/vercel-react-best-practices` (every task) and `/web-design-guidelines` (Tasks 2–5), and read `.claude/skills/json-to-graphql-query-guidelines/SKILL.md` (Tasks 1 and 5). The guideline rules this PR must meet are already written into the Decisions below (from the design's guidelines review), so a failed guideline fetch does not block a task.
- **TDD.**
  - Each task writes its failing tests first and records the RED run in its log.
  - A test that passes before the change is a **guard**; it is marked "guard" below and its passing run is recorded.
  - A test that fails to import or compile before its task (a new export, a new field) is RED, not a guard.
  - Every non-guard test names the break it catches ("catches: …" below).
- **Required mutations.** Each task lists them. The reviewer applies each by hand with the Edit tool, runs the named test, sees it fail, and undoes it with the Edit tool. Mutations are never committed.
- **Schema contract.**
  - Every GraphQL selection this PR adds or changes gets a `validateOperation` (or `validateDocument`) test from `__tests__/helpers/schema-contract.ts`, the helper #128's tests use (`__tests__/lib/graphql-fragments.test.ts`, `__tests__/hooks/use-game-subscription.test.ts`).
  - The helper builds the schema from `git show HEAD:schema.graphqls`, so the synced schema must be committed at HEAD (it is, after the #128 merge).
  - No response name may be selected as both nullable and non-null in one selection set. #128's `addedToGame: { __aliasFor: "game" }` is the pattern; this PR adds fields only inside that alias.
- **Commands.**
  - Vitest: `npm test -- run <files> 2>&1 | tee <log>`. Quote paths with brackets: `"__tests__/[locale]/feed/actions.test.ts"`.
  - Type check: `npx tsc --noEmit` (it includes `__tests__/` and `tests/`; `tsconfig.json` includes `**/*.ts(x)`). Lint: `npm run lint`. Neither needs a lock.
  - **Every Playwright run** is: `flock /tmp/claude-1000/s/469229652006/scratchpad/gradle-test.lock npx playwright test --project=chromium --reporter=list <spec files> 2>&1 | tee <log>`. Never run Playwright outside the lock. If the controller names a different lock file in a dispatch, use that one.
  - `--reporter=list` is required: the config's `html` reporter opens a report server on failure and blocks the shell.
  - Before a Playwright run, check port 3000: `ss -ltnp 'sport = :3000'`. Playwright reuses a running server (`reuseExistingServer` is true locally). If one is listening, `readlink /proc/<pid>/cwd` must be this worktree; otherwise stop and report.
  - Read results from the log file. Never re-run a test only to grep for another part of its output.
  - During tasks run Playwright on the affected specs with `--project=chromium`. The bare three-browser `npx playwright test` runs once, in the ready gate (Task 6). A chromium run is never called "the full suite".
- **Project rules (`CLAUDE.md`) that bind this PR.**
  - Response types use `field: T | null`, never `field?: T | null`.
  - No barrel files; import from the defining file.
  - GraphQL selections are `json-to-graphql-query` objects, never query strings.
  - All visible text goes through the Typography components (`TypographyMuted`, `TypographyLarge`, …) and next-intl; every string lives in `messages/en.json`. The existing `" · "` separator literal in `game-card.tsx:80` is the precedent for the hero's `·`.
  - `cn()` for conditional classes. Navigation imports (`Link`) come from `@/i18n/navigation`.
  - Server components by default: `game-detail-hero.tsx` stays a server component.
  - Ternaries, not `&&`, for conditional rendering in new code.
  - No new test packages; `fireEvent`, not user-event.
  - Engine traps: WebKit gives a broken `<img>` a 0×0 box (assert names as text, not avatar visibility); Firefox ignores synthesized `mouse.wheel`. Intl may print U+202F before "AM"/"PM": Testing Library's and Playwright's default text matching collapse it to a space; raw string comparisons must `.replace(/\s+/g, " ")` first.
- **Comments.** None, in code or tests. `.claude/agents/comment-sicko.md` keeps only legal headers, vendor-forced gotchas, lint pragmas for faulty rules, public-API JSDoc and external issue links. Nothing in this PR qualifies.
- **Editing.** Source edits use the Edit and Write tools only (no `sed -i`, heredocs or shell redirection into source files; redirection into the log folder is fine). Never `git stash`, `git checkout -- <path>` or `git restore` over work.
- **Git.**
  - Stage explicit paths. Never stage `.claudedoc/` or `.superpowers/`.
  - One commit per task, after the checkpoint passes: `git add <paths> && git commit -m "<subject>" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"`.
  - A denied `git add` or `git commit` is reported, never worked around.
- **Checkpoint after each task (run by the controller).** After the task's GREEN run: code simplifier, then the comment-sicko pass, then a code reviewer (who applies the required mutations), then fix rounds, then the commit. All on Opus. Implementers dispatch no subagents.
- **PR description.** Never links `.claudedoc` files. Ends with `🤖 Generated with [Claude Code](https://claude.com/claude-code)`. Nothing is deployed ("deployed" means merged to `main` and pulled locally).

## Review Focus

Concrete cases a reviewer must see working, each with its proof.

1. **A date-only logged game shows its day everywhere, and never a time.**
   - Expected: `startDay: "2026-11-22"` reads "Nov 22, 2026" on a card and "Played Sunday, Nov 22, 2026" on its page, for a formatter in `Pacific/Kiritimati` (UTC+14) and in `Pacific/Pago_Pago` (UTC−11) alike. No "12:00" anywhere.
   - Tests: `game-date.test.ts` "formats a date-only game as the same calendar day in every zone, without a time" (Task 2); `game-card.test.tsx` "shows a date-only game's calendar day, not a relative time" (Task 2); `game-detail-hero-recorded.test.tsx` "shows Played with the calendar day in UTC−11 and UTC+14" (Task 3); Playwright `game-detail-logged.spec.ts` (Task 3) and the three card specs (Task 2).
2. **A date-only game logged in the last week never reads "x hours ago" or "just now" (A3).**
   - Expected: its card shows the calendar day. A timed game keeps today's relative wording.
   - Tests: `game-card.test.tsx` (Task 2); Playwright `games-list.spec.ts`, `home.spec.ts`, `user-profile.spec.ts` "a logged date-only card …" with a day 1 day ago (Task 2).
3. **A logged game with no score never shows 0–0 (L4).**
   - Expected: the card's headline is "Alice Example vs Bob Example"; the page shows the status pill, the matchup and "No score recorded", and no Edit Score pencil, for the owner and for anyone else.
   - Tests: `game-card.test.tsx` "shows the matchup instead of a score when no score was recorded" (Task 2); `game-score-block.test.tsx` "shows the matchup and No score recorded, without a score or an edit button" (Task 4); Playwright `game-detail-logged.spec.ts` "owner …" and "non-member …" (Task 4).
4. **A planned tennis game whose stored `bestOf` is null (read back as 0) can have its score edited, and a saved score with more sets than `bestOf` stays editable.**
   - Expected: the tennis form receives `bestOf` 3; a saved 4-set score with `bestOf` 3 opens with 4; Save sends `updateGameParticipants`.
   - Tests: `game-score-block.test.tsx` bestOf cases (Task 4); Playwright `game-detail.spec.ts` "authenticated: planned tennis game stored without best-of saves an edited score" (Task 4).
5. **The "added you" notification shows the date played.**
   - Expected: "Alice added you to a Tennis game on Nov 22", titled "Added to a Game". A date-only game shows its calendar day in every zone; a timed one shows the viewer's day; a deleted game keeps "added you to a game" with no link.
   - Tests: `added-to-game-notification.test.tsx` (Task 5).
6. **A recorded game whose recorder is gone (`recordedBy` null: deleted account, or redacted for a blocked viewer).**
   - Expected: "Played Sunday, Nov 22, 2026" with no "Recorded by" and never "@undefined".
   - Test: `game-detail-hero-recorded.test.tsx` "shows Played without Recorded by when the recorder is gone" (Task 3).
7. **A score added later arrives live.**
   - Expected: the subscription selects `scoreRecorded`, and the reducer merges it, so "No score recorded" turns into the score without a reload.
   - Tests: `use-game-subscription.test.ts` and `game-live-reducer.test.ts` (Task 1).

---

## Findings (what the code does today)

All evidence is from the sync210 checkout.

| # | Area | Today | Evidence |
|---|---|---|---|
| F1 | Synced schema | `Game` has `origin: GameOrigin!`, `startDay: Date` (non-null only for date-only games; then `startDate` is the start of that day in the saver's zone, "for ordering only"), `recording: GameRecording`, `scoreRecorded: Boolean!`, `selfRemovedUsers: [User!]!`, `shareToken: String`. `GameRecording { recordedBy: User, recordedAt: DateTime! }`. `AddedToGameNotification.game: Game` (nullable). `game(id: ID!, token: String): Game`. `games` and `followingActivityFeed` both return `GameConnection!`. Tennis `bestOf: Int!`; pickleball and volleyball `bestOf: Int`. | `schema.graphqls:1299-1319`, `:1546-1594`, `:8070-8095`, `:10461-10475`, `:1395`, `:1415`, `:1432` |
| F2 | Response types | `GameNode` (`src/lib/types/game.ts:200-223`), `GameDetail` (`:250-272`), `FeedGameNode` (`src/lib/types/feed.ts:33-50`) and `GameEventGame` (`src/lib/types/game-event.ts:11-21`) have none of the F1 fields. `constants.ts` has no `GameOrigin`. | files named |
| F3 | Card sites: six selections, one component | All six select `startDate` only: (1) signed-out home Discover `src/app/[locale]/page.tsx:185-220` (node `:200-216`); (2) Activity Feed `src/app/[locale]/feed/actions.ts:23-61` (node `:28-54`, used by the signed-in home page and feed load-more); (3) Games → Discover `src/app/[locale]/games/page.tsx:142-180` (node `:157-176`); (4) Games → My Games `games/page.tsx:290-335` (node `:304-326`); (5) `loadMoreGames` `src/app/[locale]/game/actions.ts:494-511` (`nodeSelection`) and `:518-538`; (6) profile history `buildGamesQuery` `src/app/[locale]/user/[username]/page.tsx:83-124` (node `:98-118`). Every list renders `GameCard` (`game-infinite-list.tsx:79`, `discover-feed.tsx:327`/`:338`, `activity-feed.tsx:96`, `profile/game-history.tsx:59`). | files named |
| F4 | Which selections a test can reach | (5) and (2) are exported server actions with tests (`__tests__/[locale]/game/actions.test.ts:482-697`, which already validates the signed-in query at `:499-512`; `__tests__/[locale]/feed/actions.test.ts`, no validation yet). (1), (3), (4) and (6) sit inside page files: no test imports a page, and a page file may not export other names. | `grep` of `__tests__` for `page"` imports: none |
| F5 | Detail selection | `gameQueryFields` is a module-private const in the page file (`src/app/[locale]/game/[id]/page.tsx:80-110`), used at `:129-137`. No test validates it. | file named |
| F6 | Subscription and reducer | The subscription's `game { … }` selects `id gameStatus viewerGameRole viewerCan visibility metadata participants` (`src/hooks/use-game-subscription.ts:50-63`); its document is validated (`__tests__/hooks/use-game-subscription.test.ts:115-128`). `GAME_EVENT` merges `gameStatus viewerGameRole viewerCan visibility participants metadata` (`src/components/game/live/game-live-reducer.ts:36-47`). | files named |
| F7 | Card date | `game-card.tsx:57-68`: formats `new Date(startDate)` with hour and minute; a Final game within 7 days (`RECENT_FINAL_MS`, `:46`, `:65-67`) shows `format.relativeTime`; upcoming shows "Mar 10 · 07:00 PM" (`:68`). No `<time>` element. A date-only game therefore shows "x hours ago" or a made-up time. | file named |
| F8 | Card score | `game-card.tsx:181-196` renders `GameScore` whenever the game is not upcoming and has two sides. Tennis, pickleball and volleyball scores default null metadata to 0 (`score/tennis-score.tsx:52-53`, `pickleball-score.tsx:40-41`, `volleyball-score.tsx:40-41`): a logged game without a score shows 0–0. | files named |
| F9 | Hero | `game-detail-hero.tsx:40-46` formats `startDate` with `month: "long"`, hour and minute in the server's zone and passes it to `GameHeroContent` (`:88`; shown large for SCHEDULED, `live/game-hero-content.tsx:42-51`) and to the date row (`:90-96`, its `Calendar` icon has no `aria-hidden`). Nothing reads `recording`. | files named |
| F10 | Score block | `game-score-block.tsx:114-163` passes `tennisBestOf` straight to `TennisScoreForm`; pickleball null → 3 (`:137-142`); volleyball null → 5 (`:154-158`). The backend converter returns 0 for a null stored tennis `bestOf` (backend `TennisGameMetadataToTennisGameMetadataGraphQLDto.java:14`), and the form's schema is `.max(bestOf)` (`scoreboard/tennis-score-form.tsx:80-86`), so every set is refused. The pencil shows when `viewerCan.update` and the game is IN_PROGRESS or COMPLETE (`:33-36`, `:180-191`); its forms open at 0 when there is no metadata. | files named |
| F11 | Notification (#128) | `AddedToGameNotification` renders "{name} added you to a {sport} game" with no date (`notification-item.tsx:53-65`; `getKnownNotificationContent(notification, tSports)` at `:34-37`; `useFormatter()` already at `:116`). Fragment: `addedToGame: { __aliasFor: "game", id, sportType }` (`graphql-fragments.ts:364-372`). Type `addedToGame: NotificationGame \| null` (`types/notification.ts:30-34`). Messages `notificationTemplates.addedToGame` with title "Added to Game" (`messages/en.json:869-872`). Tests: `__tests__/components/notification/added-to-game-notification.test.tsx` (renders with real messages, no `timeZone`), `__tests__/lib/graphql-fragments.test.ts:60-81` (string and validation). | files named |
| F12 | Time zone today | `src/i18n/request.ts` returns no `timeZone`; the layout's `NextIntlClientProvider` (`[locale]/layout.tsx:74`) inherits the server's own zone. Server and client both format in the Next server's zone, so a Playwright `timezoneId` does not reach any formatter until W2a-3. Vitest runs with `TZ=America/New_York` (`vitest.config.mts`). next-intl's per-call `timeZone` option overrides the global one (probed with `createFormatter` from `next-intl`). | files named; probe |
| F13 | Blocked-user redaction | The backend redacts a user the viewer blocked to an id-only object (`BlockedUserRedaction.java:10-17`) in `Game.selfRemovedUsers` (`GameParticipantController.java:619-662`, `:648`), `GameRecording.recordedBy` (`GameRecordingController.java:113-138`) and team rosters (`GameParticipantController.java:785-803`). Its own test of the redaction selects only `id firstName` (`GameParticipantControllerGraphQlTest.java:1485-1507`). Selecting the non-null `username`/`displayName` of a redacted user is a non-null error that propagates to the nearest nullable parent: `recordedBy` (nullable) for the recorder, but the whole `game` for `selfRemovedUsers: [User!]!`. | backend files named, read at `391a076b` |
| F14 | Test fixtures | `tsc` covers tests. Fixtures typed as the changed types: `makeGame` in `game-card.test.tsx:55` (`GameNode`), `game-detail-hero.test.tsx:68`, `game-score-block.test.tsx:133`, `game-detail-actions.test.tsx:66`, and `makeGameEventGame`/`makeGameDetail` in `live/game-live-reducer.test.ts:30`/`:47`. Others cast `as unknown as GameDetail` (`game-stats`, `game-participants`, `game-detail-client` tests). `game-score-block.test.tsx` mocks every form except pickleball and baseball and does not expose `bestOf`. | files named |
| F15 | Playwright mocks | `mockGame` (`tests/fixtures/mock-data/games.ts:35-71`) has none of the F1 fields; `mockFeedResponse` builds on it. There is no notifications spec in `tests/pages/` (#128 added none). | files named |

## Design corrections

| # | Design says | This plan does | Why |
|---|---|---|---|
| DC1 | §9.1 adds `selfRemovedUsers: userRefFragment` to `gameQueryFields` in W2a-1, and §4.1 types it. | **Not selected and not typed in W2a-1.** A Task 1 test pins its absence. W2a-8, its first consumer, must pick a selection the redaction cannot break (only `id` and nullable fields), or the backend must drop blocked users from the list instead of redacting them. | F13: an owner who blocked a player who had removed themselves would get a null `game`, so their own game page would show not-found. Nothing in W2a-1 reads the field. |
| DC2 | §14 nests the notification keys under `"notification"`. | They stay under `notificationTemplates.addedToGame`. | That is the namespace the component reads (`notification-item.tsx:113`, `en.json:860`). |
| DC3 | §14: `"played": "Played {date}"`. | `"played": "Played <time>{date}</time>"`. The English output is the same. | §5.1/§9.3 want `<time dateTime>` around the date only. next-intl rich values must be strings, numbers or Dates, so the element can only come from a tag. |
| DC4 | §16.1 test paths `app/game/load-game.test.ts` and "each file's existing test" for the six card selections. | `__tests__/[locale]/game/load-game.test.ts`; the card selections are validated as described in D10. | The repo keeps route tests under `__tests__/[locale]/…` (F4). Four of the six selections live in page files that have no tests and cannot export (F4). |
| DC5 | §9.1 implies `gameQueryFields` stays in the page. | It moves to `src/app/[locale]/game/[id]/load-game.ts`, the file W2a-4 grows with `getGamePage` and `loadGameStats`. | A page file cannot export it for a test (F5). |
| DC6 | §3 and §9.1 do not list `src/lib/types/game-event.ts`. | `GameEventGame` gains `scoreRecorded` and `shareToken`. | The reducer reads them from the event (F6). |
| DC7 | §16.2: "notifications spec (extend #128's)". | No Playwright notifications spec. The date is proven in Vitest with real messages and a real formatter in three zones (Task 5). | #128 added no spec and none exists (F15); a new one needs bell and MSW scaffolding that is out of proportion here. |
| DC8 | §16.2: the logged-game spec under `timezoneId` "Pacific/Kiritimati" and "America/Los_Angeles" proves A6. | The spec keeps both zones, but the A6 proof in W2a-1 is the Vitest formatter test. | Until W2a-3, the browser zone never reaches a formatter (F12). The spec becomes a real A6 test after W2a-3 with no edit. |

## Decisions

### D1. Types (Task 1)

`src/lib/constants.ts`, beside the other enums:

```ts
export enum GameOrigin {
  PLANNED = "PLANNED",
  LOGGED = "LOGGED",
}
```

`src/lib/types/game.ts`:

```ts
export interface GameRecording {
  recordedAt: string;
  recordedBy: UserRef | null;
}
```

- `GameNode` gains `startDay: string | null; scoreRecorded: boolean; shareToken: string | null;` after `startDate`.
- `GameDetail` gains the same three plus `origin: GameOrigin; recording: GameRecording | null;`.
- `FeedGameNode` (`src/lib/types/feed.ts`) gains the same three as `GameNode`.
- `GameEventGame` (`src/lib/types/game-event.ts`) gains `scoreRecorded: boolean; shareToken: string | null;`.
- No `selfRemovedUsers` (DC1). No `isRecorded` / `isLogged` helpers: nothing in W2a-1 needs them; the hero narrows on `game.recording` directly. W2a-5 and W2a-6 add them.

### D2. Selections (Task 1)

`src/lib/graphql-fragments.ts`:

```ts
export const gameRecordingFields = {
  startDay: true,
  scoreRecorded: true,
  shareToken: true,
};
```

- Each of the six card selections (F3) spreads `...gameRecordingFields` on the line after `startDate: true`. That includes `loadMoreGames`'s base `nodeSelection` (both signed-in and signed-out queries get it).
- `src/app/[locale]/game/[id]/load-game.ts` (new) exports `gameQueryFields`: today's object from `page.tsx:80-110` unchanged, plus

  ```ts
  ...gameRecordingFields,
  origin: true,
  recording: { recordedAt: true, recordedBy: userRefFragment },
  ```

  `page.tsx` imports it from `@/app/[locale]/game/[id]/load-game` and drops its local copy. Nothing else moves in this PR.
- `use-game-subscription.ts`: the `game` selection gains `scoreRecorded: true, shareToken: true` after `visibility: true`.
- `game-live-reducer.ts` `GAME_EVENT`: `mergedGame` gains `scoreRecorded: event.game.scoreRecorded, shareToken: event.game.shareToken`.
- All new fields are scalars except `recording.recordedBy`, which is nullable, so the blocked-user redaction (F13) can only null `recordedBy`, never the game.

### D3. `src/lib/game-date.ts` (Task 2)

```ts
import type { createFormatter } from "next-intl";

export type GameDateFormatter = ReturnType<typeof createFormatter>;
export type GameDateStyle = "card" | "hero" | "short" | "notification";
export interface GameDateSource {
  startDate: string;
  startDay: string | null;
}

export function calendarDayToDate(day: string): Date
export function isDateOnly(game: Pick<GameDateSource, "startDay">): boolean
export function formatGameDate(format: GameDateFormatter, game: GameDateSource, style: GameDateStyle): string
export function gameDateTimeAttr(game: GameDateSource): string
```

- `GameDateFormatter` is the type `useFormatter()` and `getFormatter()` both return (next-intl declares `useFormatter(): ReturnType<typeof createFormatter>`). The type-only import keeps the module usable from server and client code.
- `calendarDayToDate("2026-11-22")` is `new Date(Date.UTC(2026, 10, 22))`.
- `isDateOnly` is `game.startDay != null`.
- `gameDateTimeAttr` returns `startDay` for date-only games, else `startDate` unchanged.
- `formatGameDate`: a date-only game formats `calendarDayToDate(startDay)` with the date-only options below **plus `timeZone: "UTC"`**; a timed game formats `new Date(startDate)` with the timed options and no `timeZone` (the formatter's zone).

| Style | Date-only options (always with `timeZone: "UTC"`) | Timed options | Example, date-only / timed (America/Chicago, `2026-11-23T00:30:00Z`) |
|---|---|---|---|
| `card` | `year: "numeric", month: "short", day: "numeric"` | same plus `hour: "2-digit", minute: "2-digit"` (today's card) | "Nov 22, 2026" / "Nov 22, 2026, 06:30 PM" |
| `hero` | `weekday: "long", year: "numeric", month: "short", day: "numeric"` | same plus `hour: "numeric", minute: "2-digit", timeZoneName: "short"` | "Sunday, Nov 22, 2026" / "Sunday, Nov 22, 2026, 6:30 PM CST" |
| `short` | `month: "short", day: "numeric"` | today's upcoming text: `` `${dateTime({ month: "short", day: "numeric" })} · ${dateTime({ hour: "2-digit", minute: "2-digit" })}` `` | "Nov 22" / "Nov 22 · 06:30 PM" |
| `notification` | `month: "short", day: "numeric"` | `month: "short", day: "numeric"` | "Nov 22" / "Nov 22" |

- `hero` uses `hour: "numeric"` to match the design's example "6:30 PM CST" (§5.1 leaves the digits open).
- The hero style changes how **planned** games' dates look too (weekday, short month, zone name): §9.3 says games that are not recorded keep their line "but through `formatGameDate`". This is listed under behaviour changes in the PR description.

### D4. Cards (`game-card.tsx`, Task 2)

- `metaDate` = `isFinal && isRecent && !isDateOnly(game) ? format.relativeTime(startDate, now) : formatGameDate(format, game, "card")`. `isRecent` keeps today's rule.
- `shortDate` = `formatGameDate(format, game, "short")`.
- Both are wrapped in `<time dateTime={gameDateTimeAttr(game)}>`: inside the existing `TypographyMuted` meta row and inside the upcoming `<span aria-label=…>`.
- The headline branch condition becomes `isUpcoming || participants.length < 2 || !game.scoreRecorded`, so a game without a score shows `participantsDisplay` ("A vs B"), never `GameScore`.
- The link (`/game/${game.id}`) is unchanged; `gameHref` is W2a-5.

### D5. Hero (`game-detail-hero.tsx`, Task 3)

- `formattedDate = formatGameDate(format, game, "hero")`, still passed to `GameHeroContent`.
- The date row (today `:90-96`) becomes a `TypographyMuted` with `className="flex flex-wrap items-center justify-center gap-1"`:
  - `<Calendar className="size-3.5" aria-hidden="true" />` (the attribute is new; the icon is decorative);
  - when `game.recording` is non-null: `t.rich("game.recorded.played", { date: formattedDate, time: (chunks) => <time dateTime={gameDateTimeAttr(game)}>{chunks}</time> })`;
  - otherwise `<time dateTime={gameDateTimeAttr(game)}>{formattedDate}</time>`;
  - when `game.recording?.recordedBy` is non-null: `<span aria-hidden="true">·</span>` then `t.rich("game.recorded.recordedBy", { username, link: (chunks) => <Link href={`/user/${username}`} className="rounded-sm underline underline-offset-2 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{chunks}</Link> })`.
- `Link` from `@/i18n/navigation`. Nothing else in the hero changes; the "Private" badge stays as it is.

### D6. Score block (`game-score-block.tsx`, Task 4)

- **No score.** When `!game.scoreRecorded`, the non-editing area renders, instead of `GameScore` and the pencil:

  ```tsx
  <div className="flex flex-col items-center gap-2 text-center">
    {statusPill}
    <TypographyLarge className="text-2xl font-bold font-heading text-pretty">{`${nameA} ${t("profile.games.vs")} ${nameB}`}</TypographyLarge>
    <TypographyMuted>{t("game.scoreboard.noScoreRecorded")}</TypographyMuted>
  </div>
  ```

  - The matchup is a decision, not in the design: `GameScore` is the only place a non-scheduled hero names the sides, so dropping it without a matchup would hide who played.
  - No pencil: today's table forms open at 0 with no metadata, which is the 0–0 this PR removes. **Add Score** arrives in W2a-15.
  - The finalized badge and the live wrapper are unchanged.
- **`bestOf` fallback** (§7.3), a module-private function in `game-score-block.tsx`:

  ```ts
  function editableBestOf(bestOf: number | null, fallback: number, savedSets: number): number
  ```

  It returns `Math.max(bestOf != null && bestOf >= 1 ? bestOf : fallback, savedSets)`.
  - Tennis: `editableBestOf(tennisBestOf, 3, n)`; pickleball: `editableBestOf(pickleballBestOf, 3, n)`; volleyball: `editableBestOf(volleyballBestOf, 5, n)`.
  - `n` is the larger of the two sides' saved set counts: `sets.length` for `TennisParticipantMetadata` and `VolleyballParticipantMetadata`, `games.length` for `PickleballParticipantMetadata`, 0 otherwise.
  - Treating 0 like null for all three sports is a decision: the design names it for tennis; one rule is simpler, and 0 is never a valid best-of.

### D7. Notification (Task 5)

- `src/lib/types/notification.ts`:

  ```ts
  export interface AddedToGameGame extends NotificationGame {
    startDate: string;
    startDay: string | null;
  }
  ```

  `AddedToGameNotification.addedToGame: AddedToGameGame | null`. The other notifications keep `NotificationGame`.
- The fragment's alias becomes `addedToGame: { __aliasFor: "game", id: true, sportType: true, startDate: true, startDay: true }`.
- `getKnownNotificationContent(notification, tSports, format: GameDateFormatter)`. The `AddedToGameNotification` case adds `date: addedToGame ? formatGameDate(format, addedToGame, "notification") : ""` to `richParams`. `NotificationItem` passes its existing `formatter`.

### D8. Messages (`messages/en.json`)

New keys, merged into existing objects:

```json
"game": {
  "recorded": {
    "played": "Played <time>{date}</time>",
    "recordedBy": "Recorded by <link>@{username}</link>"
  },
  "scoreboard": {
    "noScoreRecorded": "No score recorded"
  }
}
```

Changed (#128's keys, DC2):

```json
"notificationTemplates": {
  "addedToGame": {
    "title": "Added to a Game",
    "body": "{hasAddedBy, select, yes {<link>{displayName}</link>} other {Someone}} added you to {hasGame, select, yes {a {sportType} game on {date}} other {a game}}"
  }
}
```

Tasks 3, 4 and 5 each add only their own keys.

### D9. Test fixtures

- `__tests__/helpers/planned-game-fields.ts` (new, Task 1):

  ```ts
  export const plannedGameFields = {
    origin: GameOrigin.PLANNED,
    startDay: null,
    recording: null,
    scoreRecorded: true,
    shareToken: null,
  } satisfies Pick<GameDetail, "origin" | "startDay" | "recording" | "scoreRecorded" | "shareToken">;
  ```

  The typed fixtures of F14 spread it before `...overrides`. Spreading extra keys into a `GameNode` or `GameEventGame` literal is allowed.
- `tests/fixtures/mock-data/games.ts`:
  - `mockGame` gains defaults `origin: "PLANNED", startDay: null, recording: null, scoreRecorded: true, shareToken: null` (Task 1). Existing specs are unaffected; without `scoreRecorded: true`, Task 2 and Task 4 would hide every mocked score.
  - `calendarDayDaysAgo(days: number): string` returns the UTC calendar day `days` before now, as `YYYY-MM-DD` (Task 2).
  - `mockLoggedGame(overrides?: Record<string, unknown>)` (Task 2) returns `mockGame({ … , ...overrides })` with: `id: "game-logged-1"`, `sportType: "TENNIS"`, `metadata: { __typename: "TennisGameMetadata", tennisFormat: "SINGLES", tennisBestOf: 3, tiebreakFinalSet: true }`, `gameStatus: "COMPLETE"`, `origin: "LOGGED"`, `startDate: "2026-11-22T06:00:00Z"`, `startDay: "2026-11-22"`, `recording: { recordedAt: "2026-11-23T02:00:00Z", recordedBy: { __typename: "User", id: "user-dev", username: "dev", displayName: "Dev", profilePicture: null } }`, `scoreRecorded: false`, `shareToken: "AbCdEfGhIjKlMnOpQrStUv"`, `visibility: "PUBLIC"`, `description: null`, and `participants: buildConnection([...])` with two `mockParticipant({ __typename: "IndividualParticipant", id, participant: { __typename: "User", id, displayName, username, profilePicture: null }, metadata: null })` for "Alice Example" (`alice`) and "Bob Example" (`bob`).
  - `mockGuestParticipant` (§16.2) is not added here; it belongs to W2a-6.

### D10. Validating the six card selections

- `gameRecordingFields` is validated inside one node selection that holds **every** field any of the six sites selects (`id description startDate endDate sportType metadata gameStatus viewerGameRole visibility statEntryMode viewerInvitation viewerFollowingUsers location participants`, with `distance` on the edge), under both `games` and `followingActivityFeed`. Each site's node is a subset of that superset, and removing fields from a valid selection set keeps it valid, so this covers all six.
- `loadMoreGames` (both branches) and `loadFeedGames` are also validated end to end on the object they send.
- The ready gate greps each of the six sites for `...gameRecordingFields`.
- The alternative, moving the four page-file selections into exported modules, adds about 300 changed lines for no behaviour change.

### D11. PR size

About 1,150 changed lines including tests, near the design's ~1,050 and under the 1,200 limit. No split.

## File map

**Create**
- `src/lib/game-date.ts` (Task 2)
- `src/app/[locale]/game/[id]/load-game.ts` (Task 1)
- `__tests__/helpers/planned-game-fields.ts` (Task 1)
- `__tests__/[locale]/game/load-game.test.ts` (Task 1)
- `__tests__/lib/game-date.test.ts` (Task 2)
- `__tests__/components/game/game-detail-hero-recorded.test.tsx` (Task 3)
- `tests/pages/game-detail-logged.spec.ts` (Tasks 3, 4)

**Modify: source**
- `src/lib/constants.ts`, `src/lib/types/game.ts`, `src/lib/types/feed.ts`, `src/lib/types/game-event.ts` (Task 1)
- `src/lib/graphql-fragments.ts` (Tasks 1, 5)
- `src/app/[locale]/page.tsx`, `src/app/[locale]/games/page.tsx`, `src/app/[locale]/feed/actions.ts`, `src/app/[locale]/user/[username]/page.tsx`, `src/app/[locale]/game/actions.ts`, `src/app/[locale]/game/[id]/page.tsx` (Task 1)
- `src/hooks/use-game-subscription.ts`, `src/components/game/live/game-live-reducer.ts` (Task 1)
- `src/components/game/game-card.tsx` (Task 2)
- `src/components/game/game-detail-hero.tsx` (Task 3)
- `src/components/game/game-score-block.tsx` (Task 4)
- `src/lib/types/notification.ts`, `src/components/notification/notification-item.tsx` (Task 5)
- `messages/en.json` (Tasks 3, 4, 5)

**Modify: tests**
- `__tests__/lib/graphql-fragments.test.ts` (Tasks 1, 5)
- `"__tests__/[locale]/feed/actions.test.ts"`, `"__tests__/[locale]/game/actions.test.ts"`, `__tests__/hooks/use-game-subscription.test.ts`, `__tests__/components/game/live/game-live-reducer.test.ts`, `__tests__/components/game/game-detail-actions.test.tsx` (Task 1)
- `__tests__/components/game/game-card.test.tsx` (Tasks 1, 2)
- `__tests__/components/game/game-detail-hero.test.tsx` (Tasks 1, 3)
- `__tests__/components/game/game-score-block.test.tsx` (Tasks 1, 4)
- `__tests__/components/notification/added-to-game-notification.test.tsx` (Task 5)
- `tests/fixtures/mock-data/games.ts` (Tasks 1, 2)
- `tests/pages/games-list.spec.ts`, `tests/pages/home.spec.ts`, `tests/pages/user-profile.spec.ts` (Task 2); `tests/pages/game-detail.spec.ts` (Task 4)

Nothing else. In particular, no `index.ts`, no `src/i18n/` change, no `schema.graphqls` change.

---

### Task 1: Logged-game fields in the types, selections, subscription and reducer (about 300 lines)

No visible change. Every page selects the new fields, and every selection is validated.

**Files:** D1, D2 and D9's first two items. Source: `constants.ts`, `types/game.ts`, `types/feed.ts`, `types/game-event.ts`, `graphql-fragments.ts`, the six card sites, `[id]/load-game.ts` (create), `[id]/page.tsx`, `use-game-subscription.ts`, `game-live-reducer.ts`, `tests/fixtures/mock-data/games.ts` (`mockGame` defaults). Tests: `planned-game-fields.ts` (create), `load-game.test.ts` (create), `graphql-fragments.test.ts`, `feed/actions.test.ts`, `game/actions.test.ts`, `use-game-subscription.test.ts`, `game-live-reducer.test.ts`, and the fixture spreads in `game-card.test.tsx`, `game-detail-hero.test.tsx`, `game-score-block.test.tsx`, `game-detail-actions.test.tsx`.

**Interfaces:**
- Consumes: #128's `schema.graphqls` and `validateOperation` / `validateDocument`.
- Produces: `GameOrigin`; `GameRecording`; the new fields on `GameNode`, `GameDetail`, `FeedGameNode`, `GameEventGame`; `gameRecordingFields`; `gameQueryFields` exported from `src/app/[locale]/game/[id]/load-game.ts`; `plannedGameFields`; `mockGame` defaults.

- [ ] **Step 0: Preconditions.**
  - `mkdir -p /home/kevinlee/workspace/playground/playground-web-client-w2a/.superpowers/sdd/w2a`.
  - `git branch --show-current` is `feat/0109-w2a-log-a-game`; `git status --short` shows nothing outside `.claudedoc/`.
  - #128 is in HEAD: `grep -n '__aliasFor: "game"' src/lib/graphql-fragments.ts` and `git show HEAD:schema.graphqls | grep -c "scoreRecorded: Boolean!"` both find it. Otherwise stop and report: the controller has not merged `main`.
  - `git merge-base HEAD main > /home/kevinlee/workspace/playground/playground-web-client-w2a/.superpowers/sdd/w2a/base-w2a1.txt`.
- [ ] **Step 1: Write the failing tests.**
  - `__tests__/lib/graphql-fragments.test.ts`, new `describe("gameRecordingFields")`:
    - `it("selects startDay, scoreRecorded and shareToken")`: `toEqual({ startDay: true, scoreRecorded: true, shareToken: true })`. Catches: a field dropped from the constant.
    - `it("validates beside every field the six card selections use, under games and followingActivityFeed")`: one `validateOperation("query", { games: { __args: { input: {}, first: 1 }, edges: { cursor: true, distance: true, node: superset } }, followingActivityFeed: { __args: { first: 1 }, edges: { cursor: true, node: superset } } })` is `[]`, with `superset` as in D10 (use `gameMetadataFragment`, `viewerInvitationFragment`, `viewerFollowingUsersFragment`, `participantNodeFragment`, `location: { name, address: { city, state, country } }`, `participants: { __args: { first: 10 }, edges: { cursor: true, node: participantNodeFragment } }`). Catches: a misspelt field or a nullability clash in any card selection.
  - `__tests__/[locale]/game/load-game.test.ts` (create), `describe("gameQueryFields")`:
    - `it("validates as a game query")`: `validateOperation("query", { game: { ...gameQueryFields, __args: { id: "1" } } })` is `[]`.
    - `it("selects origin, the three recording fields and the recording with its recorder")`: `toMatchObject({ origin: true, startDay: true, scoreRecorded: true, shareToken: true, recording: { recordedAt: true, recordedBy: userRefFragment } })`. Catches: the hero or score block missing data.
    - `it("does not select selfRemovedUsers")`: `not.toHaveProperty("selfRemovedUsers")`. Catches: DC1 (an owner who blocked a self-removed player gets not-found on their own game).
  - `"__tests__/[locale]/feed/actions.test.ts"`: `it("selects the recording fields and validates against the schema")`: after `loadFeedGames()`, the sent node `toMatchObject(gameRecordingFields)` and `validateOperation("query", mockAuthQuery.mock.calls[0][0])` is `[]`. Catches: the feed site not spreading the constant.
  - `"__tests__/[locale]/game/actions.test.ts"`, in `describe("loadMoreGames")`: `it.each([true, false])("selects the recording fields and validates when signed in is %s")`. For `false`, mock `getSession` to `null` as the existing signed-out test does and read `mockQuery`. Assert the node `toMatchObject(gameRecordingFields)` and the selection validates. Catches: the base `nodeSelection` missing them. The existing `it.each(Object.values(GameSortField))` validation is a guard.
  - `__tests__/hooks/use-game-subscription.test.ts`: `it("selects scoreRecorded and shareToken on the event's game")`: the payload query contains `scoreRecorded` and `shareToken`, and `validateDocument(payload.query)` is `[]`. Catches: live score not reaching the page.
  - `__tests__/components/game/live/game-live-reducer.test.ts`: `it("GAME_EVENT merges scoreRecorded and shareToken from the event's game")`: state game `scoreRecorded: false, shareToken: "AbCdEfGhIjKlMnOpQrStUv"`; event game `scoreRecorded: true, shareToken: null`; the merged game has `true` and `null`. Catches: "No score recorded" staying after a live score.
  - Create `__tests__/helpers/planned-game-fields.ts` (D9) and spread it into the F14 fixtures, so `tsc` passes once the types change.
- [ ] **Step 2: RED.** `npm test -- run __tests__/lib/graphql-fragments.test.ts "__tests__/[locale]/game/load-game.test.ts" "__tests__/[locale]/feed/actions.test.ts" "__tests__/[locale]/game/actions.test.ts" __tests__/hooks/use-game-subscription.test.ts __tests__/components/game/live/game-live-reducer.test.ts 2>&1 | tee …/t1-red.log`. Expected: the new tests fail (missing exports, missing fields); the existing ones pass.
- [ ] **Step 3: Implement** D1, D2 and the `mockGame` defaults of D9.
- [ ] **Step 4: GREEN.** The Step 2 command plus `__tests__/components/game` (`t1-green.log`), then `npx tsc --noEmit` and `npm run lint` (append to `t1-green.log`). All pass.
- [ ] **Step 5: Playwright guard.** `game-detail.spec.ts games-list.spec.ts home.spec.ts user-profile.spec.ts` under the lock (`t1-pw.log`); all pass. This proves the moved `gameQueryFields` and the `mockGame` defaults keep today's pages working.
- [ ] **Required mutations:**
  - Remove `...gameRecordingFields` from `loadFeedGames` → "selects the recording fields and validates against the schema" fails.
  - Rename `startDay` to `startedDay` in `gameRecordingFields` → "validates beside every field …" fails.
  - Add `selfRemovedUsers: userRefFragment` to `gameQueryFields` → "does not select selfRemovedUsers" fails.
  - Delete `scoreRecorded: event.game.scoreRecorded` from the reducer → the merge test fails.
  - Delete `scoreRecorded: true` from the subscription → its test fails.
- [ ] **Step 6: Commit** (after the checkpoint): `feat(game): select when a logged game was played, whether it has a score, and who recorded it`.

### Task 2: `game-date.ts` and date-only, no-score cards (about 340 lines)

**Files:** D3, D4 and the rest of D9. Create `src/lib/game-date.ts`, `__tests__/lib/game-date.test.ts`. Modify `src/components/game/game-card.tsx`, `__tests__/components/game/game-card.test.tsx`, `tests/fixtures/mock-data/games.ts` (`calendarDayDaysAgo`, `mockLoggedGame`), `tests/pages/games-list.spec.ts`, `tests/pages/home.spec.ts`, `tests/pages/user-profile.spec.ts`.

**Interfaces:**
- Consumes: Task 1's types and `mockGame` defaults.
- Produces: `GameDateFormatter`, `GameDateStyle`, `GameDateSource`, `calendarDayToDate`, `isDateOnly`, `formatGameDate`, `gameDateTimeAttr` (D3); `mockLoggedGame`, `calendarDayDaysAgo` (D9).

- [ ] **Step 1: Write the failing tests.**
  - `__tests__/lib/game-date.test.ts`. Use the real `createFormatter({ locale: "en", timeZone })` from `next-intl`. Compare strings after `.replace(/\s+/g, " ")`.
    - `it("calendarDayToDate is midnight UTC of that day")`: `"2026-11-22"` → `"2026-11-22T00:00:00.000Z"`.
    - `it("isDateOnly is true only with a startDay")`.
    - `it("gameDateTimeAttr is the startDay for a date-only game and the instant for a timed one")`.
    - `it("formats a date-only game as the same calendar day in every zone, without a time")`: `{ startDate: "2026-11-21T11:00:00Z", startDay: "2026-11-22" }` under `Pacific/Kiritimati` and `Pacific/Pago_Pago`. Both give `card` "Nov 22, 2026", `hero` "Sunday, Nov 22, 2026", `short` "Nov 22", `notification` "Nov 22", and none matches `/\d:\d\d/`. Catches: formatting `startDate` in the viewer's zone (Pago_Pago would read Nov 21), or a made-up time (L3, A6).
    - `it("formats a timed game in the formatter's zone, with the hero naming the zone")`: `{ startDate: "2026-11-23T00:30:00Z", startDay: null }` under `America/Chicago`: `card` "Nov 22, 2026, 06:30 PM", `hero` "Sunday, Nov 22, 2026, 6:30 PM CST", `short` "Nov 22 · 06:30 PM", `notification` "Nov 22". Catches: wrong per-style options, or a `timeZone: "UTC"` leaking into timed formatting.
  - `__tests__/components/game/game-card.test.tsx`. Turn the `useFormatter` mock's `dateTime` into a `vi.hoisted` `vi.fn` that returns `"Mar 10, 2026, 07:00 PM"` when `opts.year && opts.hour`, `"Mar 11, 2026"` when `opts.year` without `opts.hour`, `"Mar 10"` when `opts.month`, otherwise `"07:00 PM"` (existing expectations keep their text).
    - `it("shows a date-only game's calendar day, not a relative time")`: COMPLETE, `startDay: "2026-03-11"`, `startDate: "2026-03-11T05:00:00Z"` (within the mocked 7 days). No "2 days ago"; "Mar 11, 2026" shown; a `time[datetime="2026-03-11"]` exists; `dateTime` was called with `new Date("2026-03-11T00:00:00.000Z")` and `expect.objectContaining({ timeZone: "UTC" })`. Catches: A3 "x hours ago" for a date-only game.
    - `it("keeps the relative time for a recent timed game, inside a time element")`: the default game shows "2 days ago" inside `time[datetime="2026-03-10T19:00:00Z"]`. Catches: missing `<time>` (GL C2).
    - `it("wraps an upcoming game's date in a time element")`: the existing upcoming game's "Mar 10 · 07:00 PM" sits in a `<time>`. Catches: the short date losing `<time>`.
    - `it("shows the matchup instead of a score when no score was recorded")`: COMPLETE, `scoreRecorded: false` → "Team Alpha vs Team Beta" shown; "45" and "Winner" absent. Catches: 0–0 (L4).
  - `tests/fixtures/mock-data/games.ts`: add `calendarDayDaysAgo` and `mockLoggedGame` (D9).
  - Playwright. In each, `const day = calendarDayDaysAgo(1)`, `const game = mockLoggedGame({ startDay: day, startDate: \`${day}T06:00:00Z\` })`, `const expected = new Intl.DateTimeFormat("en-US", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(\`${day}T00:00:00Z\`))`, and `const card = page.locator("main a[href$='/game/game-logged-1']")`.
    - `games-list.spec.ts` `test("authenticated: a logged date-only card shows its day without relative wording")`: `msw.use(withMeGuard(() => mockGamesListResponse([game])))`; `card.locator(\`time[datetime="${day}"]\`)` has text `expected`; `card` does not contain `/ago|just now/i`. Catches: A3 on the Games list.
    - `games-list.spec.ts` `test("authenticated: a logged card without a score shows the matchup, not 0–0")`: `card` contains "Alice Example vs Bob Example". Catches: L4 on cards.
    - `home.spec.ts` `test("authenticated: a logged date-only feed card shows its day without relative wording")`: `withMeGuard(() => mockFeedResponse([game]))`; same two date assertions.
    - `user-profile.spec.ts` `test("a logged date-only history card shows its day without relative wording")`: `withMeGuardMap({ user: mockUserResponse(), games: mockGamesListResponse([game]) })`, `authenticatedPage.goto("/en/user/otheruser")`; same two date assertions.
- [ ] **Step 2: RED.** `npm test -- run __tests__/lib/game-date.test.ts __tests__/components/game/game-card.test.tsx 2>&1 | tee …/t2-red.log`, then Playwright `tests/pages/games-list.spec.ts tests/pages/home.spec.ts tests/pages/user-profile.spec.ts` under the lock (`t2-pw-red.log`). Expected: the new tests fail; the rest pass.
- [ ] **Step 3: Implement** D3 in `src/lib/game-date.ts` and D4 in `game-card.tsx`.
- [ ] **Step 4: GREEN.** The Step 2 Vitest command (`t2-green.log`), `npx tsc --noEmit`, `npm run lint`, then the Step 2 Playwright command (`t2-pw-green.log`).
- [ ] **Required mutations:**
  - Make `isDateOnly` return `false` → the date-only `game-date` test and "shows a date-only game's calendar day …" fail.
  - Remove `timeZone: "UTC"` from the date-only options → "formats a date-only game as the same calendar day in every zone …" fails.
  - Remove `!isDateOnly(game)` from `metaDate` → "shows a date-only game's calendar day, not a relative time" fails.
  - Remove `!game.scoreRecorded` from the headline condition → "shows the matchup instead of a score …" fails.
- [ ] **Step 5: Commit** (after the checkpoint): `fix(game): show a date-only game's day on cards, never a time or "just now", and the matchup when it has no score`.

### Task 3: "Played … · Recorded by" on the game page (about 190 lines)

**Files:** D5, D8 `game.recorded`. Modify `src/components/game/game-detail-hero.tsx`, `messages/en.json`, `__tests__/components/game/game-detail-hero.test.tsx` (only the `@/i18n/navigation` mock). Create `__tests__/components/game/game-detail-hero-recorded.test.tsx`, `tests/pages/game-detail-logged.spec.ts`.

**Interfaces:**
- Consumes: `formatGameDate`, `gameDateTimeAttr` (Task 2); `GameRecording` (Task 1); `mockLoggedGame` (Task 2).
- Produces: `messages` keys `game.recorded.played`, `game.recorded.recordedBy`; the spec file Task 4 extends.

- [ ] **Step 1: Write the failing tests.**
  - `game-detail-hero-recorded.test.tsx` (create).
    - Mock `next-intl/server` with an async factory: `getTranslations` resolves `createTranslator({ locale: "en", messages })` (`messages` from `messages/en.json`) and `getFormatter` resolves `createFormatter({ locale: "en", timeZone: zone.current })`, with `zone` from `vi.hoisted`.
    - Mock `@/i18n/navigation`'s `Link` as an `<a>` (as `added-to-game-notification.test.tsx` does), and `GameHeroContent` and `SportBadge` as stubs (as `game-detail-hero.test.tsx` does; the stub renders `formattedDate` in `data-testid="formatted-date"`).
    - Fixture: the `game-detail-hero.test.tsx` game with `plannedGameFields`, `gameStatus: COMPLETE`, then per test `recording: { recordedAt: "2026-11-23T02:00:00Z", recordedBy: { __typename: "User", id: 9, username: "dev", displayName: "Dev", profilePicture: null } }`, `startDay: "2026-11-22"`, `startDate: "2026-11-21T11:00:00Z"`.
    - `it("shows Played with the calendar day in UTC−11 and UTC+14")`: under `Pacific/Pago_Pago`, then (re-rendered) `Pacific/Kiritimati`, the text "Played Sunday, Nov 22, 2026" is present and the date row has no `/\d:\d\d/`. Catches: L3/A6 on the page.
    - `it("wraps only the date in a time element")`: `time[datetime="2026-11-22"]` has text "Sunday, Nov 22, 2026". Catches: `<time>` missing, or wrapping "Played".
    - `it("links Recorded by to the recorder's profile, underlined, with a hidden separator")`: the link named "@dev" has `href="/user/dev"` and class `underline`; a `span[aria-hidden="true"]` with text "·" precedes "Recorded by". Catches: X10 (colour-only link), O5/S8 missing.
    - `it("shows Played without Recorded by when the recorder is gone")`: `recordedBy: null` → "Played Sunday, Nov 22, 2026" present; no "Recorded by", no link, no "@". Catches: "@undefined".
    - `it("shows a timed recorded game's time and zone")`: `startDay: null`, `startDate: "2026-11-23T00:30:00Z"`, zone `America/Chicago` → "Played Sunday, Nov 22, 2026, 6:30 PM CST". Catches: the hero style dropping the time or zone.
    - `it("shows a planned game's date without Played, in the hero style")`: `recording: null`, `startDate: "2026-03-10T19:00:00Z"`, zone `UTC` → the row reads "Tuesday, Mar 10, 2026, 7:00 PM UTC" inside a `<time>`, there is no "Played", and the `formatted-date` stub shows the same text. Catches: "Played" on planned games; `GameHeroContent` given another format.
  - `game-detail-hero.test.tsx`: add the same `@/i18n/navigation` mock only (the hero now imports `Link`). Its existing tests are guards.
  - `tests/pages/game-detail-logged.spec.ts` (create). For each `zone` of `["Pacific/Kiritimati", "America/Los_Angeles"]`, a `test.describe(\`logged game page in ${zone}\`)` with `test.use({ timezoneId: zone })` and:
    - `test("shows Played and Recorded by, with no time")`: `msw.use(withMeGuard(() => ({ data: { game: mockLoggedGame() } })))`; `authenticatedPage.goto("/en/game/game-logged-1")`; `getByText("Played Sunday, Nov 22, 2026")` visible; `locator('time[datetime="2026-11-22"]')` has text "Sunday, Nov 22, 2026"; link named "@dev" has `href` "/en/user/dev"; `main` does not contain `/12:00/`.
    - DC8: until W2a-3 the zone does not reach the formatter; Vitest above is the A6 proof.
- [ ] **Step 2: RED.** `npm test -- run __tests__/components/game/game-detail-hero-recorded.test.tsx __tests__/components/game/game-detail-hero.test.tsx 2>&1 | tee …/t3-red.log`; Playwright `tests/pages/game-detail-logged.spec.ts` under the lock (`t3-pw-red.log`).
- [ ] **Step 3: Implement** D5 and the `game.recorded` keys of D8.
- [ ] **Step 4: GREEN.** The Step 2 commands (`t3-green.log`, `t3-pw-green.log`), plus `npx tsc --noEmit`, `npm run lint`, and Playwright `tests/pages/game-detail.spec.ts` as a guard.
- [ ] **Required mutations:**
  - Drop the `game.recording` branch (always render the plain `<time>`) → "shows Played with the calendar day …" fails.
  - Render "Recorded by" whenever `game.recording` is set, with `recordedBy?.username` → "shows Played without Recorded by when the recorder is gone" fails.
  - Remove `underline` from the link's classes → "links Recorded by … underlined …" fails.
- [ ] **Step 5: Commit** (after the checkpoint): `feat(game): show "Played … · Recorded by" on recorded games`.

### Task 4: "No score recorded" and the `bestOf` fallback (about 210 lines)

**Files:** D6, D8 `game.scoreboard.noScoreRecorded`. Modify `src/components/game/game-score-block.tsx`, `messages/en.json`, `__tests__/components/game/game-score-block.test.tsx`, `tests/pages/game-detail-logged.spec.ts`, `tests/pages/game-detail.spec.ts`.

**Interfaces:**
- Consumes: `GameDetail.scoreRecorded` (Task 1), `mockLoggedGame` (Task 2), the spec file (Task 3).
- Produces: nothing used later in this PR. W2a-15 adds **Add Score** inside D6's no-score block.

- [ ] **Step 1: Write the failing tests.**
  - `game-score-block.test.tsx`. Add `"game.scoreboard.noScoreRecorded": "No score recorded"` and `"profile.games.vs": "vs"` to the translation map. Make the tennis and volleyball form mocks render `data-best-of={bestOf}` on their root, and add a pickleball form mock that does the same.
    - `it("shows the matchup and No score recorded, without a score or an edit button")`: COMPLETE, `scoreRecorded: false`, `viewerCan.update: true`, `statusPill={<span>Final</span>}` → "Team Alpha vs Team Beta", "No score recorded" and "Final" shown; no `game-score` test id; no "Edit Score" button. Catches: 0–0, or a pencil opening a form at 0.
    - `it("opens the tennis form with best of 3 when the stored best-of reads back as 0")`: tennis, `tennisBestOf: 0`, two IndividualParticipants with two saved sets each; click "Edit Score" → `data-best-of="3"`. Catches: every set refused on old planned tennis games.
    - `it("bounds the tennis form by the saved sets when there are more than best-of")`: `tennisBestOf: 3`, four saved sets → `"4"`. Catches: a saved 4-set score that cannot be re-saved.
    - `it("keeps a tennis best-of of 5")`: guard.
    - `it("opens the pickleball form with best of 3 when best-of is 0")`: catches 0 treated as valid. `it("opens the pickleball form with best of 3 when best-of is null")`: guard.
    - `it("bounds the volleyball form by five saved sets when best-of is 3")`: `"5"`. Catches: the bound missing for volleyball. `it("opens the volleyball form with best of 5 when best-of is null")`: guard.
  - `tests/pages/game-detail-logged.spec.ts`, outside the zone loop:
    - `test("owner sees the matchup and No score recorded, with no Edit Score")`: `mockLoggedGame()` → "Alice Example vs Bob Example" and "No score recorded" visible; `getByRole("button", { name: "Edit Score" })` count 0.
    - `test("a non-member sees No score recorded")`: `mockLoggedGame({ viewerGameRole: null, viewerCan: mockGameViewerCan() })` → "No score recorded" visible.
  - `tests/pages/game-detail.spec.ts`, `test("authenticated: planned tennis game stored without best-of saves an edited score")`:
    - `mockGame` with `sportType: "TENNIS"`, `gameStatus: "COMPLETE"`, `metadata: { __typename: "TennisGameMetadata", tennisFormat: "SINGLES", tennisBestOf: 0, tiebreakFinalSet: true }`, and two IndividualParticipants with `TennisParticipantMetadata` sets `6–3` and `6–4`.
    - An `http.post("*/graphql")` handler (as in `user-profile.spec.ts:19-33`) answers `me`, `game`, and `updateGameParticipants` with `{ data: { updateGameParticipants: { __typename: "UpdateGameParticipantsResponse", participants: [] } } }`, and records that last query's text in a test variable.
    - Click "Edit Score", then "Save Score". `expect.poll(() => captured)` contains "updateGameParticipants"; the page has no text `/Cannot exceed 0 sets/`. Catches: F10 end to end.
- [ ] **Step 2: RED.** `npm test -- run __tests__/components/game/game-score-block.test.tsx 2>&1 | tee …/t4-red.log`; Playwright `tests/pages/game-detail-logged.spec.ts tests/pages/game-detail.spec.ts` under the lock (`t4-pw-red.log`).
- [ ] **Step 3: Implement** D6 and the key of D8.
- [ ] **Step 4: GREEN.** The Step 2 commands (`t4-green.log`, `t4-pw-green.log`), plus `npx tsc --noEmit` and `npm run lint`.
- [ ] **Required mutations:**
  - Replace `bestOf >= 1` with `true` in `editableBestOf` → "opens the tennis form with best of 3 when the stored best-of reads back as 0" fails.
  - Drop the `Math.max(…, savedSets)` → "bounds the tennis form by the saved sets …" fails.
  - Render the pencil in the no-score branch → "shows the matchup and No score recorded, without … an edit button" fails.
- [ ] **Step 5: Commit** (after the checkpoint): `fix(game): show "No score recorded" for a game saved without a score, and keep old tennis scores editable`.

### Task 5: The date played in "added you" notifications (about 110 lines)

**Files:** D7, D8 `notificationTemplates.addedToGame`. Modify `src/lib/types/notification.ts`, `src/lib/graphql-fragments.ts`, `src/components/notification/notification-item.tsx`, `messages/en.json`, `__tests__/lib/graphql-fragments.test.ts`, `__tests__/components/notification/added-to-game-notification.test.tsx`.

**Interfaces:**
- Consumes: `formatGameDate`, `GameDateFormatter` (Task 2); #128's notification code.
- Produces: `AddedToGameGame`.

- [ ] **Step 1: Write the failing tests.**
  - `graphql-fragments.test.ts`: change #128's expected string to `"... on AddedToGameNotification { addedToGame: game { id sportType startDate startDay } addedBy { id username displayName } }"`. Catches: the date not selected. #128's validation test is a guard and must stay green (proves the alias still keeps the nullable `game` apart).
  - `added-to-game-notification.test.tsx`:
    - `renderItem(overrides, timeZone = "UTC")` passes `timeZone` to `NextIntlClientProvider`. The default `addedToGame` becomes `{ id: 42, sportType: SportType.TENNIS, startDate: "2026-11-21T11:00:00Z", startDay: "2026-11-22" }`.
    - Update #128's tests: the title is "Added to a Game" (both places), and the first test's link text is "Alice added you to a Tennis game on Nov 22". Catches: title and date missing (T1).
    - `it("shows a date-only game's calendar day in every zone")`: `timeZone` `"Pacific/Pago_Pago"` → link text contains "game on Nov 22". Catches: formatting `startDate` (would read Nov 21).
    - `it("shows a timed game's day in the viewer's zone")`: `startDay: null`, `startDate: "2026-11-23T03:00:00Z"`, `timeZone` `"America/Chicago"` → contains "game on Nov 22". Catches: timed games formatted as a calendar day in UTC (would read Nov 23).
    - #128's null-game tests stay: "Alice added you to a game", no link (guards apart from the title).
  - `tsc` will flag any other `AddedToGameNotification` literal; give it `startDate` and `startDay` too.
- [ ] **Step 2: RED.** `npm test -- run __tests__/lib/graphql-fragments.test.ts __tests__/components/notification/added-to-game-notification.test.tsx 2>&1 | tee …/t5-red.log`.
- [ ] **Step 3: Implement** D7 and the D8 notification change.
- [ ] **Step 4: GREEN.** The Step 2 command plus `__tests__/components/notification __tests__/hooks/use-notification-subscription.test.ts` (`t5-green.log`), `npx tsc --noEmit`, `npm run lint`.
- [ ] **Required mutations:**
  - Pass `{ ...addedToGame, startDay: null }` to `formatGameDate` → "shows a date-only game's calendar day in every zone" fails.
  - Remove `startDay: true` from the alias → the fragment string test fails.
- [ ] **Step 5: Commit** (after the checkpoint): `feat(notification): show the date played in "added you" notifications`.

### Task 6: W2a-1 ready gate (about 0 lines)

- [ ] **Step 1:** `npx tsc --noEmit` and `npm run lint` (`gate-static.log`). Both clean.
- [ ] **Step 2:** Full Vitest: `npm test -- run 2>&1 | tee …/gate-vitest.log`. Record the totals.
- [ ] **Step 3:** `npm run build 2>&1 | tee …/gate-build.log`. It must pass (it also proves no page file exports an extra name).
- [ ] **Step 4:** The bare three-browser run, once: `flock /tmp/claude-1000/s/469229652006/scratchpad/gradle-test.lock npx playwright test --reporter=list 2>&1 | tee …/gate-playwright.log` (port 3000 check first). Record passed / failed / flaky per browser. A Firefox- or WebKit-only failure goes back to the task that owns the spec, then one more bare run.
- [ ] **Step 5: Scope checks** against `base=$(cat …/base-w2a1.txt)`:
  - `git diff --name-only $base` equals the file map (plus nothing under `.claudedoc/` or `.superpowers/`).
  - No added comments: `git diff $base -- '*.ts' '*.tsx' '*.mts' | grep -nE '^\+\s*(//|/\*|\*\s)|^\+.*\{/\*'` prints nothing.
  - No barrel files: `git diff --name-only --diff-filter=A $base | grep -E '(^|/)index\.tsx?$'` prints nothing.
  - No visible string outside `messages/en.json`: read every added JSX text node in `git diff $base -- 'src/**/*.tsx'`; the hero's `·` (aria-hidden, precedent `game-card.tsx:80`) is the only literal.
  - Each of the six card sites has `gameRecordingFields`: `grep -c "gameRecordingFields"` on `src/app/[locale]/page.tsx`, `src/app/[locale]/games/page.tsx` (expect 2), `src/app/[locale]/feed/actions.ts`, `src/app/[locale]/user/[username]/page.tsx`, `src/app/[locale]/game/actions.ts`.
  - `grep -rn "selfRemovedUsers" src` prints nothing (DC1).
  - `git diff $base -- messages/en.json` adds only the D8 keys and changes only `notificationTemplates.addedToGame`.
- [ ] **Step 6: PR description outline.**
  - **Goal:** the five bullets at the top of this plan.
  - **Verification:** Vitest totals; `tsc`, lint and build clean; the three-browser Playwright totals per browser.
  - **Behaviour changes:** date-only cards show the day, not a relative time; cards and pages of games without a score show the matchup and "No score recorded" instead of 0–0, with no pencil; "Played … · Recorded by @x" on recorded games; every game page's date now reads like "Tuesday, Mar 10, 2026, 7:00 PM UTC" (weekday, short month, zone name), still in the server's zone until W2a-3; old planned tennis games with no stored best-of can be scored again; "Added to a Game … on Nov 22".
  - **Design departures, one line each:** DC1 (`selfRemovedUsers` not selected: redaction would null the game for an owner who blocked a self-removed player); DC3 (`<time>` tag inside "Played"); DC5 (`gameQueryFields` moved to `load-game.ts`); DC7 (no Playwright notifications spec); DC8 (time-zone spec meaningful after W2a-3); D6 (matchup in the no-score block; 0 treated as no best-of for all three sports).
  - **Open owner questions that touch this PR:** none of §22 (Q1–Q8 are about share links, participants, the log flow and removal). Name the DC1 follow-up for W2a-8 or the backend.
  - **Not in this PR:** the "Not in this PR" list at the top.
  - No `.claudedoc` links; the last line is `🤖 Generated with [Claude Code](https://claude.com/claude-code)`.

---

## Could not be determined from the code

1. **Does a redacted user's non-null `username` really fail the whole `game` through `selfRemovedUsers`?** Inferred from GraphQL null propagation, `[User!]!`, and the backend's own redaction test selecting only `id firstName` (F13). W2a-1 avoids the field; pinned by Task 1 "does not select selfRemovedUsers". W2a-8 or the backend must settle it.
2. **The same mechanism on team rosters**, an existing selection (`TeamInstance.roster: [User!]!` with `userRefFragment`; the backend redacts rosters too, F13). A blocked roster member could null a game page, and any GraphQL error empties the Activity Feed (`feed/actions.ts:63-66` returns null on errors). Not touched and not tested here: report it as found-not-fixed in the PR, for a separate check against the running backend.
3. **The Next dev server's own zone during Playwright** (the machine's `TZ`). The logged-game specs assert only date-only text and calendar days computed in UTC, so they hold in any zone (Tasks 2–4). Timed formatting is pinned in Vitest with explicit zones (Tasks 2, 3).
4. **Whether a blocked recorder arrives as `recordedBy: null` with an `errors` entry.** The page reads `data.game` and ignores `errors`, so the UI result is the same as a deleted recorder; pinned by Task 3 "shows Played without Recorded by when the recorder is gone".
5. **Whether ICU prints U+202F before "PM"** in the Node and browser versions in use. Every expected-text comparison collapses whitespace (Global Constraints; Tasks 2, 3, 5).

## Self-review notes

- **Design coverage for W2a-1** (§21 row and the sections it draws on):
  - §4.1 types → Task 1 (D1). `selfRemovedUsers` → dropped (DC1). `isRecorded`/`isLogged` → deferred (D1). The notification type → Task 5.
  - §5.1 `game-date.ts`, its four styles and `gameDateTimeAttr` → Task 2. Cards, relative time only when timed, `<time>` → Task 2. Hero → Task 3. Notification → Task 5. `data-tz-sensitive` → W2a-3, not here.
  - §7.3 `bestOf` fallback for old games → Task 4.
  - §9.1 `gameQueryFields`, subscription, reducer, schema checks → Task 1 (and Task 5 for the notification fragment).
  - §9.3 hero date line, "Private" badge unchanged, score block "No score recorded", the pencil's `bestOf` → Tasks 3 and 4. Add Score → W2a-15.
  - §9.4 the six card selections, cards, game page, notifications → Tasks 1, 2, 3, 4, 5. `gameHref` → W2a-5.
  - §12 game page and card states for no score → Tasks 2, 4. §13 X10, X16, GL C2, GL C8 → Tasks 2, 3. §14 keys → D8, Tasks 3–5.
  - §16.1 rows for W2a-1 → `game-date.test.ts` (Task 2), `game-card.test.tsx` (Task 2, without `?t=`), `game-score-block.test.tsx` (Task 4, without Add Score), `added-to-game-notification.test.tsx` (Task 5), schema-contract rows (Tasks 1, 5). §16.2 `mockGame` defaults (Task 1), `mockLoggedGame` (Task 2), `game-detail-logged.spec.ts` W2a-1 parts (Tasks 3, 4), card specs (Task 2).
- **Could not be turned into a task:** the notifications Playwright spec (DC7: none exists to extend); the `timezoneId` A6 proof in Playwright (DC8: impossible before W2a-3); the `selfRemovedUsers` selection (DC1: unsafe); `mockGuestParticipant` (W2a-6's).
- **Placeholder scan:** every step names its files, tests, assertions, commands and the decision it implements. No "TBD" or "handle edge cases".
- **Name consistency:** `gameRecordingFields`, `gameQueryFields`, `plannedGameFields`, `formatGameDate`, `gameDateTimeAttr`, `isDateOnly`, `calendarDayToDate`, `GameDateFormatter`, `editableBestOf`, `mockLoggedGame`, `calendarDayDaysAgo`, `AddedToGameGame` are spelled the same in D1–D9, the tasks and the ready gate.
- **Estimates:** Task 1 ≈ 300, Task 2 ≈ 340, Task 3 ≈ 190, Task 4 ≈ 210, Task 5 ≈ 110, Task 6 0. Total ≈ 1,150 changed lines including tests, under the 1,200 split line.
