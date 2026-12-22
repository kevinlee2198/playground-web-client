# Adversarial Review: Whole-Team Stat Entry in a Grid

**Reviewed:** `design.md` (2026-12-21) against `requirements.md` (R1–R119, S1–S10), the web client at
`playground-web-client-up` and the backend at `playground-backend` (read only).
**Verdict:** not ready. Three blockers. Two need the owner to decide first (tallies, league games).

Severity: **Blocker** = wrong numbers, lost data or a product hole in normal use, so it must be settled before B1/C3/C4 starts.
**Major** = will cause real bugs or rework under realistic conditions. **Minor** = edge cases, wrong facts in the design,
or over-building. "Verified" means I read the code cited. "Suspected" means I reasoned it from documented framework behaviour but did not run it.

---

## Blockers

### X1. Tallies are lost, and undo can overwrite someone else's change (§9, §5.4, §18 risks 5–6, R28/R43/R64/R61, S4)

**Scenario (verified against the design's own flow):** Maya and Jordan both keep the book (R63). REB for player 7 is 3.
Both press "+" within the same second. Each client works out 3+1 from its own view and queues the *absolute* value 4
(§6.3 step 1; `CellLocal.value`). The server serialises the two PATCHes under the row lock (§9.1) and stores 4 twice.
Final value 4, with one rebound lost and no conflict shown to anyone. S4 ("end with both of their changes kept") fails.
Tallying is the main thing courtside scorekeepers do (R28 "+"/"−", R43 ±1, S10), so this happens in normal use.

The same flaw shows up in three more places:
- **R66 path:** Maya's +1 (3→4) is `saving`. Jordan's +1 arrives live as 4. Maya's cell keeps her local 4, her save lands
  after Jordan's and writes 4. The two increments end up as one, and the "cell shows whatever the server holds" rule hides it.
- **Undo (risk 5):** the R61 check compares against the client's view. Anything another person saved within the event latency gets
  overwritten by the undo. Under the dev-mode rule, "accept a 1 s window" is not good enough, because the row lock that would make
  this check cheap and exact on the server is already in B1.
- **Retries:** a set-value PATCH is idempotent, so the design never needs request identity. Fixing the tally problem changes that
  (see the fix below).

**Fix: use two server primitives, one per intent. Both run inside the existing row lock.**
1. **Server-side increment for tallies.** Each `Save…StatsData` row gets `increments: [<Category>StatIncrement!]`
   (`{ field: <Category>StatField!, by: Int! }`). Under the lock the server computes `coalesce(current, 0) + by`, then runs the
   ranges and rules on the merged row, as B2 already does. Typing, paste and Delete stay absolute sets, so R64 "last save wins"
   still holds for typed values. Sending the same field in both `increments` and a set in one row is `InvalidInputError`.
2. **Expected-value check for undo.** Each row gets `expect: [<Category>StatExpectation!]` (`{ field, value }`, nullable value).
   If the current value differs, that field is refused with a typed `StatChangedError { field }` and the rest of the row is
   applied. The client shows R61's "Can’t undo: {name} changed this since". Risk 5 goes away.
3. **Request idempotency.** Increments are not idempotent. A retry after the 15 s timeout or a dropped answer (§6.3 steps 4–5)
   would add the increment twice. Add `requestId: ID!` to every bulk input and a `stats_save_request(id uuid primary key, game_id,
   created_at)` row inserted in the same transaction. On a duplicate id, return the current rows without applying anything. This
   is not a lock table: it only records requests that were applied.

**What changes in the client store:**
- `CellLocal` for a tally holds `delta` instead of `value`. Display is `(server ?? 0) + pendingDelta`. Further "+" presses add to
  the delta. A typed value replaces the delta with an absolute set. A "+" after a queued set adjusts the set.
- When a response arrives, only the part of the delta that request carried is dropped. A live event replaces `server`, and the
  display stays correct with no conflict branch. This removes the tally cases from R65/R66.
- The undo entry for a tally stores `delta: +1` and undoes as `delta: −1`. It always applies, because it removes only that person's
  increment. The undo entry for a set sends `expect: after`.
- The event and `savedBy` do not change. B1 grows by about one input type per category, one small table and one refusal type.
- R64's wording needs the owner (question Q1 below).

**Why not compare-and-set for tallies:** the design is right that compare-and-set would turn concurrent tallies into conflicts, and
rebasing and resending would make the numbers flicker. Increment is the right tool for tallies, and compare-and-set is the right
tool for undo.

### X2. Live sync shows stale or wrong numbers in normal operation (§8.2, §8.4 `applySnapshot`, §18 risk 8, R77/R79/R80)

Four defects make this up. Together they mean a spectator's or editor's grid regularly differs from the server with nothing to
heal it.

1. **Missed events between render and subscription are accepted (risk 8).** The page renders with a stats snapshot. The socket
   then needs a `getAccessToken` server action, the handshake and the subscribe message. A save in that window is never seen. "The
   next save of that player heals it" does not hold for the last play of a quarter or game: the number stays wrong until reload,
   which breaks R77/R79. The fix is cheap with versions: refetch stats once after the first `connected`. The merge is idempotent.
2. **A reconnect happens every access-token lifetime, not only on drops.** `graphql-ws-client.ts:66-73` closes the socket with
   4403 thirty seconds before the token expires, and graphql-ws retries. `connected` fires again, and `use-game-subscription.ts:164-168`
   calls `onReconnect`, which §8.2 turns into `router.refresh()`. So every signed-in viewer does a full page re-render (`me`, game,
   every stats category with paging) every few minutes. The gap between close and reconnect (at least 1 s of `retryWait`) does
   lose events, so some catch-up is needed, but a full RSC refresh is the wrong tool. It also enters Next's router action queue,
   so stat saves wait behind it (see M1).
3. **`applySnapshot` deletes rows that are newer than the snapshot.** The render reads stats at T0. Player 12's first stats are
   created at T1, and the event adds the row at T2. The refresh (rendered from T0 data) lands at T3 without row 12, so
   "removes server rows absent from the snapshot" deletes it. A spectator loses the row. An editor sees empty cells for a player
   who has values (a wrong number, R18). Snapshots are frequent: every cookie-setting save, every token rotation (point 2), and every
   other page action that calls `revalidatePath("/[locale]/game/[id]")`. There are 52 call sites in `participant-actions.ts`,
   `actions.ts` and the score forms, so a scorekeeper updating the score between plays triggers one each time.
4. **The snapshot's `game` overwrites newer live state.** `SYNC_FROM_SERVER` (`game-live-reducer.ts:95-101`) replaces `game`
   wholesale, including `viewerCan` and `gameStatus`. A snapshot rendered before a `GameResultsFinalizedEvent` but delivered after
   it makes the grid editable again (R74). The next commit then fails into `loseAccess`.

**Fix:**
- Never delete rows from a snapshot. Rows for users who are not on the roster are not shown anyway (§5.5).
- Merge by `(id, version)` (see M3).
- Give game snapshots an order the client can check: a `Game.version` (or an event sequence number) on the game query and every
  snapshot event. Drop older snapshots in both the reducer and the store.
- Replace `router.refresh()` recovery with a targeted catch-up: one request (route handler, see M1) for the game snapshot plus all
  stats categories. Call it after the first `connected` and after every reconnect.
- For a planned token rotation, open the new socket before closing the old one so no events are lost, or just run the same catch-up.

### X3. B1's status rule leaves league games with no point at which stats can be entered (§15.1 B1, R3/R71, brief point 6)

**Verified:**
- `GameStatus.java:9-11`: a SCHEDULED game goes straight to FINALIZED on `CONFIRM_RESULT`.
- `GameResultStateRules.isReportableStatus` accepts SCHEDULED.
- A league result reported and confirmed without anyone pressing Start therefore never passes through IN_PROGRESS or COMPLETE.
- Today the owner, editors and admins can enter stats in SCHEDULED and FINALIZED (`basketball_stats.yaml:16-24`).
- That behaviour is pinned by `ConfirmFinalizesIntegrationTest.afterConfirm_participantPerPlayerStatCreateDenied_ownerAllowed`
  (lines 128-150), and the 0104 design decided it on purpose ("FINALIZED and SELF_REPORT semantics unchanged").

After B1, the only way to record player stats for such a game is to unfinalize it. `unfinalizeResults` "reopens confirmation" on a
league game (`game.graphqls:436`), so correcting one rebound reopens the league result. The design does not mention this, B1 would
fail that test, and the requirements never considered league games.

**Fix:** the owner decides (question Q3). Whatever the answer, B1 must say what happens to the existing test and to the 0104
decision record. If the answer is that stats are allowed once a result has been reported, B1 also needs the transition change, for
example: reporting a result on a SCHEDULED game moves it to COMPLETE.

---

## Major

### M1. Saving through a server action is the wrong transport. Choose a route handler now (§6.2, §18 risk 3)
- **Serialisation:** Next runs a client's server actions one at a time (suspected, documented framework behaviour). "Per-category
  single-flight" is therefore not the limit. All categories, plus `getAccessToken` (socket reconnects), score saves and
  `router.refresh()`, share one queue.
- **Token refresh re-renders the page:** `getAuthHeaders` → `getKeycloakTokens` → `nextCookies()` (`lib/auth.ts:75`) sets cookies
  inside the action. A cookie set in an action makes Next re-render the page into the action's response. The proxy does not renew
  tokens on POST (`proxy.ts:43`, GET only), so every access-token expiry lands on a save. That save then waits for the whole page
  loader (`me`, game, every stats category) and feeds an `applySnapshot` (X2.3).
- **Hung actions:** the 15 s timeout cannot cancel an action. The next save stays queued behind the hung one, so "treat as
  connection failure and retry" does nothing until the hung one settles.
- **Dev-mode rule:** "measure later, then maybe move" is the staged option this rule rules out.
- **Fix:** `app/api/games/[id]/stats/route.ts` (POST). Use the same Zod `patchSchema(...).strict()` and an explicit `Origin`
  check, because route handlers lack the server-action CSRF guard. `cookies()` works in route handlers without a re-render. Use it
  for the X2 catch-up too. Single-flight per category then really does control concurrency. Never release single-flight on a
  timeout, only when the request settles. Abort with `AbortController`. Cost: about the same code as the action.

### M2. Players hidden by a block still arrive in stats rows, and the new event extends that (§8.1, §15.3, risk 9, brief point 5)
- **Verified:** every stats type has `user: User!` (`statistics.graphqls:17` and the nine others). `batchMapUser`
  (`AbstractStatisticController.java:62-95`) resolves every user with no block check. The stats read rule is an unconditional ALLOW
  (`basketball_stats.yaml:9-14`). The block list only affects game visibility.
- **Today:** a viewer who blocked Carol, or is blocked by her, already gets Carol's real `User` (id and name) in the stats response.
  Only the roster's `HiddenUser` stops the table from drawing the row (`tests/pages/game-detail-hidden-player.spec.ts:84-123`
  proves the name reaches the browser and is filtered out there).
- **What the design adds:** `PlayerGameStats { user: User! }` and `getStatsByIds` "with the subscriber's block list" make this
  permanent and push it live. §15.3's `{ __typename: "HiddenUser" }` row user cannot occur. Risk 9's claim that the viewer "sees
  that teammate as HiddenUser" is wrong for stats rows.
- **Fix:** make `user: GameUser!` on `PlayerGameStats` and all ten types, resolving `HiddenUser` for a block pair. Client rows
  keyed by user id then skip hidden users by construction. Also state in §5.5 that every viewer's rows are intersected with roster
  `UserRef` ids.

### M3. Comparing versions per userId breaks when a row is deleted and created again (§8.4 step 1)
- **What happens:** `StatisticParticipantRemovalHook.onAccountsRemoved` deletes a player's rows when they leave the game, and sends
  no stats event. If they rejoin, a new row starts at `version 0` with a new `id`. A client whose store still holds the old row (say
  version 7) skips every event and response for the new row until its version passes 7 ("skip if known.version >= row.version").
- **Fix:** if the ids differ, replace the row. Otherwise compare versions. Pin this with a store unit test.

### M4. The event re-reads current rows, so values and names get attributed to the wrong saver (§8.1 resolver, §8.4, R61/R65/R91)
- **What happens:** the Java event carries only `statisticIds`, and each subscriber's resolver reads the rows after commit. Suppose
  Maya's save (v5) and Jordan's save (v6) commit close together. Maya's event resolves to the v6 row (Jordan's value) with
  `savedBy = Maya`. Jordan's event (v6) is then skipped because its version is not newer. The client shows "Maya changed this to 7"
  for Jordan's 7 (R65 note, R91 "Changed by", R61 "Can’t undo: Maya changed this").
- **Own save responses:** Jordan's value arriving inside Maya's own save response gets `origin ownSave`, so it is neither tinted
  nor attributed (§8.4 step 3).
- **Fix:** the Java event should record what the save wrote: per row, `version` and the list of changed fields. The resolver still
  applies per-viewer visibility, but it returns the row as of that version (or the client ignores fields not in `changedFields`
  for attribution). Responses should mark fields not sent by this request as "changed by someone else".

### M5. On touch, rows re-sort under the person typing (§5.5 freeze, R23)
- **What happens:** `entering = focusWithin(grid) || queued/saving`. On touch the editor lives in `TouchEntryBar`, which is a page
  portal outside the grid (§2.2, §12 item 6), so `focusWithin(grid)` is false while the person types their first value. A live event
  that changes the sort column moves the row they are editing. That is exactly what R23 forbids.
- **Fix:** `entering = focusWithin(grid) || editSession.gridId === gridId || store has queued/saving cells in grid`.

### M6. `content-visibility: auto` is already on the stats sections, and keeping it fights the grid (risk 12, §4.5, R30, R39)
- **Verified:** `game-stats.tsx:123` `TEAM_TABLES = "… [content-visibility:auto] [contain-intrinsic-size:0_200px]"`. Risk 12
  presents this as a mitigation to add, but it is already there.
- **Size jumps:** the placeholder has no `auto` keyword, so an off-screen section always lays out at 200 px. A section with a
  `max-h-[70dvh]` grid then grows when it comes back on screen. That is the same class of jump that made the project remove
  `content-visibility` from the chat list (`message-scroller.tsx:76-82`). Chromium hides it with scroll anchoring, but WebKit has
  no scroll anchoring. When Tab leaves one grid and lands in the next section, the `scrollIntoView` measured before the resize ends
  up in the wrong place.
- **Paint containment:** `content-visibility: auto` always applies paint containment, so any `CellNote` (§2.2, "one floating note
  per grid", not portalled) is clipped at the section box. R39 says the note is never cut off.
- **Fix:** remove it from the stats sections. Measure in C2 with the 60-player football fixture. If memo rows are not enough,
  virtualise rows, which the design already names as the fallback. Portal `CellNote`.

### M7. One overlay editor outside the cell breaks the grid pattern and R25 (§4.2, §11, R25, R29, R93)
- **Screen readers:** the editor is a sibling of the `<table>`, absolutely positioned over the cell. While editing, focus sits in
  an input outside any `gridcell`, so screen readers lose row and column context (R93).
- **Shift+Tab:** the browser's own Shift+Tab from that input (when the grid releases Tab at the edge, §4.3) lands on the active
  `<td>`, which comes before it in DOM order with `tabIndex=0`. It does not leave the grid.
- **Desktop only needs it for latency:** the iOS argument applies only to touch, where the editor lives in the entry bar anyway.
  Mounting one input per edit inside the active `<td>` costs less than a millisecond.
- **Positioning:** `offsetLeft/Top` must be recomputed whenever row height, `CellNote` or the sticky column changes.
- **R25:** `input.select()` "keeps the value with cursor at end" contradicts itself. `select()` selects everything, so the next
  digit replaces the value. R25 wants the cursor at the end for Enter, F2 and double-click (`setSelectionRange(len, len)`). The
  visual direction says "entering edit … selects the value", which is a conflict with R25 that the design did not report.
- **Fix:** on fine pointers, render the editor inside the active `<td>` (as a portal into the cell), and unmount it when not
  editing so Tab never lands in a hidden input. Keep the entry-bar input for touch.

### M8. The delivery plan is not green PR by PR, and C4 is too big to review (§17, brief point 10)
- **C2 after B2:** B2 renames `pitchingStats` → `stats`. C2 must re-sync the schema (it needs `version` and the tennis fields), and
  `__tests__/[locale]/game/stats-save-selections.test.ts:68,85` validates `saveBaseballPitchingStatsBulk` against it. C2 goes red
  unless it also edits or deletes the unused bulk actions.
- **B4 before C3:** B4 deletes `BasketballStatsSavedEvent`, which the current subscription document selects
  (`use-game-subscription.ts:96-123`). Between B4 and C3 the whole `gameEvents` subscription fails validation locally, including
  lifecycle events. Any client PR that re-syncs after B4 but before C3 fails `use-game-subscription.test.ts`. Merge B4 and C3
  together.
- **C2's throwaway work:** "dialogs still present" means wiring the pencil column and dialogs into `StatsGrid` only for C4 to
  delete them. Under the dev-mode rule it is fine for stat entry to be unavailable locally between C2 and C4. Delete the dialogs,
  the six action files and the bulk actions in C2.
- **C4 is too big:** store write path, save transport, validation, editor, full keyboard map, paste/copy, undo/redo, conflicts,
  access loss, leave guard, self-report, and the deletions. Split it:
  - C4a: store write path, transport, validation (pure modules plus unit tests).
  - C4b: editor, keyboard map, self-report.
  - C4c: paste/copy, undo/redo.
  - C4d: status line, access notice, leave guard.
- **B6:** about 25 backend integration and test files call the single-player mutations, among them `ConfirmFinalizesIntegrationTest`,
  `ArchivedGameWriteFreezeIntegrationTest`, `AdminStatEntryIntegrationTest`, `RecordedGameRemovalIntegrationTest` (15 calls) and
  `BasketballStatsControllerGraphQlTest` (24). Size B6 for that, or move each file to bulk in the PR that already touches it.
- **B2 and the single mutations:** B2's rules also run for the single mutations, whose unions have no `InvalidInputError`. Until
  B6, a rule violation there surfaces as a top-level error (see m15).

---

## Minor

| # | Section | Finding | Recommendation |
|---|---|---|---|
| m1 | §19 last row (brief point 9) | No database CHECK constraints. The service check under the lock covers this app. But the dev-mode rule says to pick what is right long term, and CHECKs are declarative, cheap and catch any future writer (imports, SQL fixes, a new endpoint). | In V1, add range CHECKs and pair CHECKs (`attempted IS NULL OR coalesce(made,0) <= attempted`). Add one integration test proving the database refuses each. Cross-row rules stay in the service. |
| m2 | §8.1, §15.1 | `version BIGINT` / `@Version Long` exposed as `version: Int!`. The repo has a `Long` scalar (`GraphQLConfig.java:107-111`), and the other `@Version` fields (`League.java:80-82`) are `Long`. | Use `version: Long!`, or `INTEGER` with `Integer`. |
| m3 | §8.1 | "Type resolution of `PlayerGameStats` uses the default DTO-name resolver" is wrong for this repo. Domain interfaces need explicit cases in `GraphQLConfig` (graphql-best-practice skill, line 108). `GameEvent` also needs cases for the two new events (`GraphQLConfig.java:221-250`). | Add a `PlayerGameStats` type resolver, plus the `GameEvent` cases. |
| m4 | §10.2, C1 | The design creates a new `useReducedMotion()`, but `usePrefersReducedMotion` already exists (`src/hooks/use-prefers-reduced-motion.ts`). | Reuse it. |
| m5 | §5.1 `SaveProblem`, §13 rules | `InvalidInputError` has only `message/field/code` (`errors.graphqls:25-31`), so server rejections cannot fill "({limit})". | Work out the limit on the client from the merged row, or use limit-free texts for server rejections. |
| m6 | §6.3 step 1, §8.4 | `invalid` cells are re-validated only when the person commits in that row. If someone else raises "attempted" live, the cell stays "not saved" even though it is now valid. Separately, an own echo while the cell is being edited records a `conflicts` note ("You changed this to 5"). | Re-validate invalid cells in `applyServerRows`. Record a conflict only when `!self && origin.kind === "live"`. |
| m7 | §6.5 | `loseAccess` turns `saving` cells into `failed{noAccess}`. A save holding the game share lock commits *before* the finalize, but its HTTP answer often arrives after the finalize's socket event. Its cells then stay "not saved", and the notice overcounts. | Keep `saving` cells until their answer arrives. Count only queued, failed and invalid cells. |
| m8 | §5.5, §6.6 | When a player is removed mid-entry, their queued or failed cells stay in `unsavedCount` but no row shows them. The leave guard asks on every navigation, and "Go to Unsaved" has nowhere to go. | On a roster removal, drop that player's local cells and tell the person with a status message (`errors.playerNotInGame` exists for this). |
| m9 | §6.3 step 4 | A `lock_timeout` (10 s) on the advisory lock, or any 5xx, becomes "Couldn’t save. Check your connection." and is retried only on `online`, reconnect or Retry. | Map server errors to their own problem text and retry them with backoff. |
| m10 | §5.5 | The freeze uses `focusWithin(grid)` for spectators too, so R24's "a row with keyboard focus keeps it while it moves" never happens. If spectators are meant to re-sort while focused, React moving a keyed `<tr>` with `insertBefore` drops focus. The "React … restores focus across moves" claim is wrong. | Ask the owner (Q5). If rows move while focused, restore focus in a layout effect after the reorder. |
| m11 | §6.6 | The history-based Back guard only arms after `onUserInput()` (`use-unsaved-changes-guard.tsx:93-105,243`). The design never calls it, so browser Back with unsaved stats is not asked about (R57). | Call `onUserInput` on the first commit. |
| m12 | §13 | `common.someoneElse` is used only by this feature (owner's `common` rule), and putting it into sentences such as `undo.conflict` builds sentences from fragments. | Use whole sentences per case (as `changedToUnknown` already does) and keep the keys under `game.stats.grid`. |
| m13 | §7.3 | `StatsEntryNotAllowedError.userIds` is never read: the client turns `notAllowed` into `loseAccess` for the whole grid (§6.3). | Drop `userIds`, or use it to mark only those rows. |
| m14 | §15.1 B2 | Until B6, the single mutations also hit the new rules, but their unions lack `InvalidInputError`. | Add the union members in B2, or delete the single mutations in C2 and B2 (see M8). |
| m15 | §8.1 | Every event makes every subscriber run `getStatsByIds` (Cerbos plan plus query) and, for editors, `capabilitiesFor` (a Cerbos batch plus four resolvers). | Fine at current scale. Note it, and cache capabilities per subscription until a `GameAccessChangedEvent` arrives. |
| m16 | §11 | `aria-describedby={helpId}` on the `<table>` is not read by NVDA when a descendant gains focus (R94). | Put the description on the active cell the first time focus enters. |
| m17 | §6.5, §8.2 | `parentArchived` must be added to the subscription's snapshot selection and to the reducer's merge (`game-live-reducer.ts:41-54`), or the archived notice never shows live. | Name both changes in C4/C3. |
| m18 | §14 F2 | `defaultOpen = viewerCan.enterStats` is uncontrolled, so a grid that becomes editable live (game started) stays collapsed. | Open it when `enterStats` flips to true, unless the person collapsed it themselves. |
| m19 | §4.3 vs R28/R44 | Touch-started edits treat Enter as "next cell", including Enter on a tablet's hardware keyboard. iOS's own previous/next form arrows have nothing to move to with one input. | Accept, and name it as a known limitation in C5. |

---

## Answers to the brief's specific questions

**Point 2: server concurrency.**
- **Lock order:** parent (share) → game `FOR SHARE` → advisory locks (one statement, hash order) → stats rows. The documented order
  in `GameRepository.java:52-56` gets a new step that the design must write into that Javadoc.
- **Deadlocks:** two overlapping 200-row bulk saves cannot deadlock each other, because all advisory locks are taken in one
  statement in hash order (`AdvisoryLock.java:18-19`). Roster removal takes the game lock exclusively, so it never interleaves with
  a save.
- **`version`:** nobody compares it server-side. Under the lock `@Version` never conflicts, so it is only an ordering number for
  clients. That is fine if M3 and X2 are fixed.
- **Derived values:** they are recalculated from the locked row only if `findAllByGameAndUserIdPairs` is the first stats read in the
  transaction. The design puts the lock before it, which is correct.
- **Two first inserts at once:** each table has a unique constraint (for example `V1__initial_schema.sql:222`). Without the lock
  this is a `DataIntegrityViolationException` (a 500 today). With the lock, the second saver reads the committed row and updates it.
  Correct.
- **Lock timeout:** the 10 s `lock_timeout` applies to advisory locks too (see m9).

**Point 3: store interleavings.** The ones that show a wrong number, lose an edit or get stuck are X1 (tallies), X2.3/X2.4
(snapshots), M3 (re-created row), M4 (attribution), m6 (stale invalid), m7 (wrongly "not saved") and m8 (unreachable dirty
cell). These are handled correctly: queued-over-saving for the same cell, an own response against an own echo in either order, and
an event during own `saving`.

**Point 5: live events and privacy.** `savedBy` gating is right. Rows leak blocked players (M2). Private games are covered,
because `getStatsByIds` applies game visibility per event. Missed events (X2.1).

**Point 6: authorization change.** Nothing outside `statistic/` writes stats (verified with grep). `viewerCan.enterStats` is read
only by `game-stats.tsx` and `stats-table.tsx` on the client. Logged and recorded games stay COMPLETE (`GameRecordingServiceImpl.java:366`,
and `finalizeResults` is false for recorded games), so they keep working. The archived write freeze is unaffected
(`parentLock.requireWritable`). The break is league games (X3) plus the test that pins today's behaviour.

---

## The ten conflicts the design resolved itself (brief point 11)

| Conflict | Resolution | Review |
|---|---|---|
| R72 "today’s archived notice" | Add `Game.parentArchived` and a notice | Right, and verified: there is no archived text anywhere in `src/`. Fix R72's wording. |
| R3/R4/R71/R73 status rule | IN_PROGRESS/COMPLETE for every role | Right for R3, but it has the league consequence in X3, which needs the owner. |
| R98 colour alone | Weight + hover + cursor | Acceptable. Weight alone carries it for touch and keyboard users. |
| R90 tint 3 s vs 1.5 s | 3 s | Right. |
| R82 400 ms vs ~0.5 s | 400 ms | Right. |
| R23 failed saves freeze order | Only queued/saving freeze after focus leaves | Right, but the freeze test misses touch (M5). |
| R44 vs R28 Enter | Enter = next cell when the edit started by touch | Acceptable (m19). |
| R117 vs R118 casing | Title Case names | Right. Accessible names are not case-sensitive for screen readers. |
| R64 last save wins | Kept for everything | Wrong for tallies (X1). The owner must refine R64. |
| R61 client-side undo check | Accept a 1 s race | Wrong under the dev-mode rule. Use a server expected-value check (X1). R61 also needs refining for tallies. |

One conflict the design did not report: visual direction item 2 ("entering edit selects the value") vs R25 (cursor at the end on
Enter/F2) (M7).

---

## The design's factual claims that are wrong

1. Risk 12 / §18: `content-visibility: auto` is described as something to add. It is already on every stats section
   (`game-stats.tsx:123`).
2. §15.3 / risk 9: stats row `user` can be `HiddenUser`, and a blocked teammate "is HiddenUser". In fact `user: User!` on all ten
   types, and blocked players come back as full `User` objects (`AbstractStatisticController.java:62-95`).
3. §8.1: `getStatsByIds` applies "the subscriber's block list". The stats read rule is an unconditional ALLOW, and the block list
   only affects which games are visible, not which rows.
4. §8.1: `PlayerGameStats` resolution "uses the default DTO-name resolver". Domain interfaces use explicit resolvers in
   `GraphQLConfig` (skill, line 108). The default applies to result unions.
5. §10.2 / C1: `useReducedMotion` is new. `usePrefersReducedMotion` already exists.
6. §18 risk 3: "Single-flight per category already serialises" and "a re-render is harmless". Next runs all of a client's actions
   one at a time, and the cookie-triggered re-render runs the whole page loader inside a save (M1).
7. §6.3 / §8.4: there is a reconnect only "after a dropped socket". In fact the client closes and reopens the socket before every
   token expiry (`graphql-ws-client.ts:66-73`), and `onReconnect` fires each time (X2.2).
8. §5.5: "React … restores focus across moves". Moving a keyed node with `insertBefore` drops focus inside it, and React does not
   restore it.
9. §4.2: `input.select()` "keeps the value with cursor at end". It selects the whole value.
10. §5.1 / §13: server rejections can carry `limit`. `InvalidInputError` has no `limit` field.
11. §17: "Each PR is green on its own CI". C2 fails `stats-save-selections.test.ts` once B2's pitching rename is synced (M8).
12. §15.1: B1's status rule is treated as a pure fix of "N3". It reverses deliberate, tested behaviour
    (`ConfirmFinalizesIntegrationTest:128-150`) (X3).

These claims I checked and found correct: every bullet of §1 Backend (first-N resolver, no row lock or `@Version`, full-row
UPDATE, Cerbos allowing any status, `6.3 → 7.0`, the shot-group getters that return a throwaway object, `calculatePoints` returning
early, `pitchingStats`, `AdvisoryLock`), and every bullet of §1 Client (signed-in only, `first: 50`, 300 ms latest-wins and
hidden-tab drop, `RECONNECTED` only flips a flag, `revalidatePath` in every stats action, no UI caller of the bulk actions, only the
basketball dialog validates).

---

## Questions only the owner can answer

**Q1. When two scorekeepers both press "+1" on the same number at the same moment, should both count?**
Today's plan keeps only one of them, because the last save overwrites the first.
*Recommendation:* yes, both count. A "+1" or "−1" always adds to whatever the number is now. A number typed in directly still
replaces the old one, and the last one typed wins. R64 changes to say this.

**Q2. Should undoing a "+1" always work, even if someone else has changed that number since?**
Undoing a "+1" takes away exactly your own 1 and leaves other people's changes alone.
*Recommendation:* yes for "+1/−1". For a number you typed, keep R61 as written: if someone changed it since, say so and don't
undo. The server checks this, so there is no one-second gap.

**Q3. League games: when can player stats be entered?**
Under the new rule, stats can be entered only while a game is in progress or complete. A league result can be reported and
confirmed without anyone pressing Start, so such a game goes straight from "scheduled" to "final" and stats can never be entered.
Today the organizer can still enter them after the result is final, and a test protects that.
*Recommendation:* reporting a result on a scheduled league game marks the game as played (complete), so stats can be entered until
the result is confirmed. After confirmation, stats are read-only, as R71 says. Fixing a stat then means reopening the result.

**Q4. Should someone who has blocked a player, or been blocked by them, see that player's stat line?**
Today the line is hidden on screen, but the player's name and numbers still reach the browser.
*Recommendation:* leave the line out entirely, and have the server stop sending the name (it sends "Hidden player" instead).

**Q5. For people only watching, should rows keep re-sorting while they have a cell selected with the keyboard?**
R24 says yes. Freezing the order while a watcher has a cell selected is simpler and never makes them lose their place.
*Recommendation:* freeze while a cell is selected, for watchers as well as scorekeepers. Change R24's last sentence.

---

## Second pass (revised design)

**Reviewed:** the rewritten `design.md` (1,133 lines, with §0.1 "Changes after adversarial review"), the reworded R24, R61 and R64,
and the new R120. I checked the new claims against both code bases again (`GameEventPublisherImpl`, `GameSubscriptionController`,
`GameStatus`, `GameLifecycleServiceImpl`, `GameResultServiceImpl`, `GameResultStateRules`, `GameCapabilityServiceImpl`,
`GameRepository` lock modes, the stats sequences, the Cerbos policies and image version, and the client's `revalidatePath` sites).

**Verdict:** not ready, but close. There are no blockers left, and the architecture now holds: increments, `expect`, `requestId`,
`Game.revision`, the started event and server-side omission of block-pair rows are all the right tools. Six Major defects sit
inside these new mechanisms (retry bookkeeping, undo, merge, request records and the report transition). Each needs a local edit
to the design, not a redesign. There is one new owner question (Q6).

**New or unresolved findings:** Blocker 0, Major 6 (N1–N6), Minor 13 (n1–n13).

### S2.1 Status of the first-pass findings

| # | Status | Where | Note |
|---|---|---|---|
| X1 | Resolved | §6.1–§6.5, §7.1, §10, §17.3 | This is what was asked for. A retry while the first attempt is still running is safe: the retry blocks on the first attempt's advisory locks (and on its uncommitted `INSERT … ON CONFLICT` key), then sees the committed record. New defects inside the mechanism: N1, N3, N4, N5. |
| X2.1 | Resolved | §9.2, §9.4 | The designer's started event is better than my "refetch after `connected`" (judged below). It depends on the sink lifecycle (n1). |
| X2.2 | Resolved | §9.4 | No `router.refresh()`. One catch-up per viewer per token lifetime. |
| X2.3 | Resolved for the case raised | §9.5, §9.6 | "Never delete" creates a new hole when a player is removed (N2). |
| X2.4 | Resolved | §9.3, §9.6 | Checked: every snapshot the client orders carries `revision` (snapshot events via `gameLiveFields`, catch-up, page props). Stats events deliberately do not. |
| X3 | Resolved for the provisional answer | §2 | The table, the Cerbos variables, the removal of `!terminal` and the alternative are all sound. The new `REPORT_RESULT` transition has side effects the design does not list (N6). |
| M1 | Resolved | §7.2 | Origin and `Sec-Fetch-Site` check, strict Zod, abort, single-flight released only when the request settles. |
| M2 | Resolved, and extended | §11 | Leaving the rows out goes further than my fix and R120 needs it. Gaps remain in the save response and the duplicate path (N5) and in empty events (n3). |
| M3 | Resolved | §9.5 | "A higher id is newer" holds only with one backend instance (n12). |
| M4 | Resolved | §9.2, §9.5 | Sound: the snapshot is built after flush, inside the transaction and under the row lock, so value, `version` and `changedFields` are exactly what this save left. |
| M5 | Resolved | §6.6 | |
| M6 | Resolved | §3.2, §20 risk 8 | |
| M7 | Resolved | §5.2, §14 item 2 | |
| M8 | Mostly resolved | §19 | Every PR is green on its own, and nothing is consumed before it exists. C3 and B7 are still large, and B1 does not list the league tests that the transition change breaks (n11). |
| m1 | Resolved | §8.3 | The CHECKs agree with PATCH clears ("a rule applies only when its limit has a value"; `coalesce` on the counted side) and with the tennis split (converted ≤ opportunities, saved ≤ faced). |
| m2 | Resolved | §9.2 | `version: Long!`. |
| m3 | Resolved | §9.2, §17.1 B7 | |
| m4 | Resolved | §12.2 | |
| m5 | Resolved | §8.2 | |
| m6 | Partly resolved | §6.4 | Cells the client marks invalid are re-validated. Cells the server rejects are dropped and never re-validated (N3). |
| m7 | Resolved | §7.6 | |
| m8 | Partly resolved | §6.7 | Local cells are dropped. The removed player's server row stays in the store (N2). |
| m9 | Resolved | §7.4 | |
| m10 | Resolved | §6.6, R24 | |
| m11 | Resolved | §7.7 | |
| m12 | Resolved | §15 | |
| m13 | Resolved | §7.1 | Dropping `userIds` is sound: nothing reads it. |
| m14 | Moot, sound | §17.1 | The rules arrive in B6, after B5 removed the single mutations. B2 adds `InvalidInputError` only to the bulk unions. |
| m15 | Resolved | §9.2 | See the over-building note on the capability cache. |
| m16 | Resolved | §13 | |
| m17 | Resolved | §9.4, §19 C4d | |
| m18 | Resolved | §3.3 | |
| m19 | Accepted as a limitation, sound | §5.3, C5 | |
| Wrong claims 1–12 | All corrected | §1 and in place | |
| My count of `revalidatePath` sites | My error | §0.1, §9.6 | The designer is right: 41 (20 in the six stats action files; 8 of the 10 in `actions.ts`, because two revalidate `/[locale]/games`; 5 in `invitation-actions.ts`; 8 in `participant-actions.ts`). |

**The fixes the designer changed, judged:**
- **Started event instead of `connected`: sound, and better than my fix.** The subscriber attaches to the sink before the started
  event is emitted, and the client only starts the catch-up read after receiving it. A save that commits after attachment is
  published after commit, so it is delivered. A save that committed before attachment is visible to the catch-up read, which
  starts later. No window remains, provided the attachment is real (n1).
- **No overlapping sockets on token rotation: sound.** The catch-up covers the close-to-reconnect gap. A second client plus event
  deduplication would cost more than one request per viewer per token lifetime.
- **Block-pair rows left out instead of `HiddenUser` rows: sound,** and required by R120, because the numbers must not reach the
  browser either. Keeping `user: GameUser!` for the other paths is right.
- **The event carries each row as the save left it: sound** (see M4 above).
- **41, not 52: confirmed.**
- **m13, m14, m19: sound.**
- **`Game.revision` in a side table: sound.** Checked: `findWithLockById` takes `FOR NO KEY UPDATE` (`GameRepository.java:28,58`)
  and statistic saves take `FOR SHARE`. Neither conflicts with the `FOR KEY SHARE` that the first `INSERT INTO game_revision` takes
  on `game` through its foreign key, so the first bump cannot deadlock against them. A single-game transaction takes the
  `game_revision` row last and waits for nothing afterwards, so it cannot be part of a wait cycle. Only snapshot writers bump, and
  they hold the row only until commit, so contention on it is negligible. The multi-game case needs one change (n8).

### S2.2 New findings: Major

#### N1. An own event that settles the request first loses its refusals and can mark saved cells "not saved" (§7.3 step 4, §7.4, R61) (MAJOR, confidence 75%)
**Problem:** §7.3 step 4 settles a request's ops when its own `GameStatsSavedEvent` arrives first and treats the later response
as "a no-op by version". In practice the event often wins: it leaves at commit over an open socket, while the response still
travels Spring → route handler → browser. Two things go wrong.
- `refused` exists only in the response. When an undo of a typed value is refused by `expect` and the event arrives first, the cell
  quietly returns to the server value. The person never sees "Can’t undo: Sam changed this since", and undo moves on. That breaks
  R61 in exactly the race it was written for.
- If the HTTP leg then fails (15 s timeout, 502), §7.4 marks that request's cells `connection` ("Not saved. Try again"), though the
  event has already proved them saved. The leave guard counts them until the retry returns.

**Fix:**
- The event settles only what is shown: the cell takes the row's value and leaves `sent`. The request stays open in `save-queue`
  until its response arrives.
- Apply `refused` from the response whatever its version.
- Detect a refusal from the event too: a sent `set` with `expect` whose field is missing from that row's `changedFields` was
  refused, so mark it `changed` straight away.
- A failed answer for a request already confirmed by its event is retried quietly, only to collect refusals, and never marks cells.
- Add both orders, each with a refusal, to `stats-store.test.ts`.

#### N2. "Snapshots never delete" keeps a removed player's deleted row, and it comes back if they rejoin (§6.7, §9.5, §9.6) (MAJOR, confidence 65%)
**Problem:** `StatisticParticipantRemovalHook` deletes a removed player's rows and sends no stats event (verified). §6.7 drops only
the player's local cells, and §9.5/§9.6 never delete a server row, so the store keeps the old row and hides it only through the
roster intersection.
- If the player rejoins in the same visit, the old numbers reappear for every viewer. An editor's "+1" displays old value + 1; the
  server applies it to an empty row (1), and the response with its higher id then makes the cell jump. That is a wrong number
  (R18) until someone saves that row.
- The same happens without a local copy. A page snapshot or catch-up rendered before the removal but delivered after the rejoin
  brings the deleted row back, because stats rows merge by `(id, version)` independently of the snapshot's `revision`.

**Fix:**
- `onRosterChanged` also drops the server rows (and change marks) of players no longer on the roster.
- Apply the stats part of a page snapshot or catch-up only when its game `revision >= current`, the same gate as its `game` part.
  Removals publish roster events, which bump the revision (`GameParticipantServiceImpl`), so a pre-removal snapshot is dropped
  whole.
- Add a store test: remove, rejoin, then a stale snapshot.

#### N3. A rule refused by the server drops a tally that a moment later would have been valid (§6.4, §7.4 `invalid`, §10 last row, R64) (MAJOR, confidence 65%)
**Problem:** the client and the server treat the same rule breach differently.
- When the client detects it, the op is kept as `invalid`, re-validated on every server row, and queued once it is valid (m6).
- When the server detects it, the op is "dropped and the cell keeps its value as `rejected` until edited" (§7.4).

So when Maya taps "+1 attempted" and Jordan taps "+1 made" on the same player in the same second (made = attempted = 3), the result
depends on which save the row lock lets in first. Maya first: both count. Jordan first: his tally is refused for "Made can’t be more
than attempted", dropped, and lost, even though Maya's +1 lands milliseconds later. R64 ("both count") holds or fails at random.

Separately, an `invalid` add has no `text` to keep (`CellLocal.text` is for typed text). If re-validation re-queues from the
displayed value, it turns the tally into an absolute `set`, which X1 exists to prevent.

**Fix:**
- Handle a server rule rejection like a client `invalid`: keep the op (add or set) in a held state, re-validate it on every server
  row of that row, and queue it again when it passes.
- Keep `OUT_OF_RANGE` from an add as a plain rejection.
- Store the held op itself, not text, for adds.

#### N4. Undo entries outlive ops that never applied, so undo can take away someone else's step (§6.5, §7.4, R61) (MAJOR, confidence 65%)
**Problem:** an undo entry is recorded at commit (§7.3 step 1), and only the unsent case and roster removal (§6.7) clear it. A "+1"
that ends `rejected` (for example `OUT_OF_RANGE` after someone typed 0), `expired`, dropped by `loseAccess`, or held as invalid
(N3) still has its entry. Undoing it queues `add −1`, which the server applies to a number the person's "+1" never reached. That
removes someone else's step, the opposite of R61 ("takes away exactly the person's own step"). The same holds for redo, and for a
typed set refused by `expect`.

**Fix:**
- Undo entries hold a reference to their op. When the op ends without applying (rejected, refused, expired, dropped), its cells
  in the entry become no-ops, as for roster removal.
- An undo of an op still held as invalid removes it locally, like an unsent op.
- Add store tests for undo after rejected, refused and expired ops.

#### N5. The request record is written before authorization, is not scoped to a game or saver, and the duplicate path skips the block filter (§7.1 steps 3–5, §17.3, R120) (MAJOR, confidence 60%)
**Problem:** §7.1 inserts the record at step 3, returns early on a duplicate, and only checks Cerbos at step 5. Three issues follow.
1. **Typed refusals may commit the record.** Only "any `InvalidInputError` rolls back". If `StatsEntryNotAllowedError`
   (step 5), `PLAYER_NOT_IN_GAME` or a game error is returned as a union value without an exception, the transaction commits the
   record with nothing applied. The client retries uncertain requests with the same id (§7.4, including after access returns), so
   that retry gets "already applied" and the values are silently lost.
2. **Ids are global and broadcast.** `stats_save_request.id` is the whole key, and every subscriber, anonymous spectators
   included, receives `requestId` in `GameStatsSavedEvent`. Replaying a seen id against another game returns "already applied",
   that other request's stored refusals (`userId:field`), and the current rows, all before any authorization check.
3. **R120 through the response.** The save response, and the duplicate path in particular, returns rows for the requested user
   ids with no block-pair filter. A crafted request naming a block-pair player returns that player's numbers. §11 filters only
   queries and events.

**Fix:**
- Insert the record after the Cerbos check, and roll back on every non-success result, not only `InvalidInputError`.
- Store `saver_id` alongside `game_id`. Treat an existing id as a duplicate only when game and saver match; otherwise answer
  `InvalidInputError` `REQUEST_ID_REUSED`.
- Send `requestId` in the event only to its saver (null for everyone else). The client needs it only to match its own saves.
- Refuse block-pair players in a save (`PLAYER_NOT_IN_GAME`), and filter response rows with the same rule as queries.
- Add integration tests for each.

#### N6. A reported game becomes COMPLETE for good, so after a dispute it can no longer be started, cancelled or rescheduled (§2.1 (a), §2.2 Lifecycle, §17.1 B1) (MAJOR, confidence 75%)
**Problem (verified):**
- `isReportableStatus` accepts SCHEDULED with no date check (`GameResultStateRules.java:11-13`, `GameResultServiceImpl.requireReportable`
  lines 401-415). Under B1 a report, even a mistaken one made before kick-off, moves the game to COMPLETE.
- A dispute deletes the result row (`GameResultServiceImpl.java:337`), and the design leaves the game COMPLETE.
- From then on:
  - `startGame` and `cancel` are SCHEDULED-only (`GameCapabilityServiceImpl.java:343-351`, `GameStatus.java:9-15`);
  - `canReschedule` is SCHEDULED-only (`GameResultStateRules.java:34-36`, `LeagueScheduleServiceImpl.java:239`);
  - league reminders select SCHEDULED games only (`LeagueGameReminderServiceImpl.java:50,62`).
- A game reported by mistake and then disputed can only be re-reported or forfeited. Today a dispute leaves it SCHEDULED, so it
  can still be played, rescheduled or cancelled.
- B1 lists only stats test moves. It also changes `GameResultServiceImplTest` (report now calls the lifecycle service) and any
  league test that reports on a SCHEDULED game and then checks the status or the `reschedule`/`start` flags.

**Fix:**
- If the owner agrees (Q6): a dispute of a result whose report moved the game from SCHEDULED returns it to SCHEDULED, through a
  `WITHDRAW_RESULT` transition (COMPLETE → SCHEDULED). It applies only to a game that reached COMPLETE by report: never started
  and `endDate` null, since `endGame` sets `endDate` and a report does not. Stats entered meanwhile stay, read-only until the game
  is played.
- Add to B1 the league tests that change, plus `GameResultServiceImplTest`.

### S2.3 New findings: Minor

| # | Section | Finding | Recommendation |
|---|---|---|---|
| n1 | §9.2 started event, §20 risk 3 (MINOR, 55%, suspected) | The "cannot be missed" guarantee rests on a real attachment to the game's sink. `GameEventPublisherImpl.subscribe` (lines 28-30) fetches the sink with `computeIfAbsent` and attaches later. `Sinks.many().multicast().onBackpressureBuffer()` auto-cancels when its last subscriber leaves, and `cleanupIfEmpty` then removes it. A subscriber that fetched the sink just before that receives its own started event, runs the catch-up, and then gets nothing more: the page looks live and is dead. This takes two subscribers on one game, the last one leaving as another joins (two tabs, or one tab rotating while another closes). | Create the sink with `onBackpressureBuffer(size, false)`, remove it atomically (`sinks.computeIfPresent` with a subscriber-count check), and emit the started event from inside the attached Flux. Add it to the risk 3 integration test. |
| n2 | §7.1, §7.2, §7.4 | An `InvalidInputError` rolls back all 200 rows and names one breach, so a paste with k breaches costs k round trips. Also, how the route gets `index` out of `InvalidInputError.field` is not specified. | Return every breach at once (a list on the error, or per-row `refused`-style entries), and specify the `field` path format (for example `stats[3].fieldGoalsMade`). |
| n3 | §9.2 `rows` resolver, R120 | An event whose rows are all filtered out for a block pair is still delivered (`rows: []`, `savedBy`). The status line would read "Sam updated 0 stats", and it hints at activity on the hidden player. | Filter such events out per subscriber before they are emitted, and have the client ignore empty `rows`. |
| n4 | §17.3 | The purge removes only the saving game's old records, so a game that stops being saved keeps its last day's records for good. The table grows with every finished game. | Purge a bounded batch of old records from any game (`WHERE created_at < now() - interval '24 hours' ORDER BY created_at LIMIT 100 FOR UPDATE SKIP LOCKED`, with an index on `created_at`). |
| n5 | §7.4 last row, §17.3 | After 12 h, an unanswered request becomes "Not saved. Enter it again", though it may have been applied. Re-entering a "+1" then counts twice. The 12 h / 24 h pair is also more machinery than needed. | Keep records for 7 days, drop the client-side expiry, and retry with the same id for as long as the tab lives. |
| n6 | R61 vs §6.4 | R61 says undoing a "+1" "always works", but if someone typed 0 in the meantime, the server refuses the `add −1` with `OUT_OF_RANGE`. | State the outcome in R61 and §6.5 (refused, with the range text). Do not clamp. |
| n7 | §7.1 `expect`, innings | `expect` on `inningsPitched` compares a `Float` to a value stored in thirds, and float equality can fail (6.2 is not exact). | Compare in thirds after the same conversion used for `set`. |
| n8 | §9.3 | "Cannot be part of a wait cycle" holds for one game per transaction. A transaction that publishes snapshot events for several games (owner archive cancellations via `pushAfterCommit`, B8 access events on archive) takes several `game_revision` rows in registration order. | Bump all of a transaction's games in one statement, in ascending id order. |
| n9 | §11, §9.2 (suspected, 50%) | `BlockedUserContext` is computed per operation, so for a subscription it is fixed at subscribe time. A block made mid-visit lets that player's rows reach the viewer until the next reconnect (at most one token lifetime). | State the bound in §11, or re-read the block pairs when filtering each event. |
| n10 | §9.4 cost | After a backend restart or network blip, every viewer reconnects and runs the full catch-up at the same moment. | Add 0–2 s of random delay before a catch-up that follows a non-planned reconnect. |
| n11 | §19 | C3 is now the largest PR: store read side, subscription rework, catch-up route, revision in reducer and page props, rolling and tinted cells, glide and freeze, announcer. Only the subscription document must land together with B7. | Move glide/freeze, roll/tint and the announcer into a C3b after the pair. Split `Game.revision`, the side table and the started event out of B7 into an additive B7a that lands first. B1 also lists the league test changes (N6). |
| n12 | §9.5 M3 | Stats ids come from pooled sequences (`allocationSize = 50`, for example `BasketballStats.java:16`). With two backend instances, a re-created row can get a lower id than the deleted one. The in-memory game sinks already assume a single instance. | Say "single backend instance" next to the id rule. N2's revision gate also makes the rule matter less. |
| n13 | §9.4 delivery | The per-row stats buffer keeps "the union of attributions". If A then B change the same field within a frame, a union names both people for B's value. | Keep the latest attribution per field (from the highest version). |

### S2.4 Over-building

- **The 12 h / 24 h request-record scheme** (n5): one retention period and no client expiry is simpler and safer.
- **The capability cache for `savedBy`, invalidated by every snapshot event** (§9.2). One computation per subscription is enough,
  because the socket reconnects every token lifetime and access changes arrive as `GameAccessChangedEvent`. Low cost either way.
- Nothing else. Each new mechanism (increments, `expect`, `requestId`, `Game.revision`, the started event, row omission, CHECKs)
  traces to R61, R64, R77–R81 or R120. The triple rule implementation (client, service, CHECK) is justified under the dev-mode rule.

### S2.5 New owner question

**Q6. A result was reported for a league game that hasn't been played, and then disputed. Should the game go back to "scheduled"?**
After the change, reporting a result marks the game as played. If the report was a mistake and is disputed, the game stays
"played": it can no longer be started, rescheduled or cancelled, and reminders stop.
*Recommendation:* yes. A dispute of a result reported before the game was started puts it back to scheduled. Stats entered in the
meantime are kept.

---

## Third pass

**Reviewed:** the revised `design.md` (1,215 lines, with the second-pass part of §0.1) and the new R61 wording. I checked §2.3–§2.4
against `GameStatus`, `GameLifecycleServiceImpl`, `GameResultServiceImpl`, `GameResultStateRules`, `GameResultFinalizationHook`,
`GameResultRepository`, `GameCapabilityServiceImpl` and `game.yaml`, and §19 against the client's current subscription document.
This pass reports only what is unresolved or newly broken.

**Verdict:** not ready. Two new Major defects remain. Each is a local edit: one in the queue and undo rules (§6.3/§6.5), one
missing row in §2.4. Everything else from the second pass is resolved, apart from two narrow races (Minor). There is one
refinement of Q6 for the owner.

**Unresolved or new:** Blocker 0, Major 2 (N7, N8), Minor 2 (n14, n15).

### S3.1 Status of the second-pass findings

| # | Status | Note |
|---|---|---|
| N1 | Resolved. The designer's version is sound. | I checked the cases where "missing from `changedFields`" might not mean "refused". **A set to the value already stored:** only `expect` sets are inferred, and an `expect` set always has `before ≠ after`, so when its check holds it changes the field. **A block-pair row:** the saver cannot save a block-pair player, so every row it sent is in its own event. **No event:** the response settles the request. **A retry:** the duplicate path publishes nothing, and the first attempt's event, if that attempt committed, settles the request. No cell is wrongly marked and no refusal is lost. |
| N2 | Resolved, one race left | See n15. |
| N3 | Resolved | |
| N4 | Partly resolved | Coalescing undoes the fix (N7). |
| N5 | Resolved | The record is written last, rollback happens on every non-success, ids are scoped to game and saver, `requestId` goes only to the saver, and block pairs are refused and filtered. A retry of a hung original waits on the advisory locks and then finds the committed record. |
| N6 | Resolved except Finalize (N8) | I walked §2.4 against the code. The flag is right through report, re-report, report on IN_PROGRESS, start, end, cancel, reschedule, forfeit (terminal), confirm, dispute, void, owner archive, the archived freeze, series games (never reported: results are league-only) and recorded games. It is also right through owner unfinalize: `GameResultFinalizationHook.beforeUnfinalize` clears the confirmation and the flag stays, so a later dispute still withdraws. The design's objection to my "`endDate` null" test is right. |
| n1 | Partly resolved | See n14. |
| n2–n13 | Resolved | |
| X2.3, m8 | Resolved, through N2 | |
| m6 | Resolved, through N3 | |
| M8 and the PR order | Resolved | Every PR is green in its own repo's CI, and nothing is used before it exists. C3a uses `revision` and the started event (B7a), `version` (B2) and `GameUser` (B4). B7a's started event is harmless to today's client: its document selects `game` on every event, so the started event arrives as one more full snapshot. B5 follows C2. C4a follows B6 and C3b. C4d follows B8. |

### S3.2 New findings: Major

#### N7. Coalescing merges two undo entries into one queued op, so one undo removes two steps or a typed value (§6.3, §6.5, R59, R61) (MAJOR, confidence 70%)
**Problem:** §6.3 coalesces queued ops and "keeps the newest op's undo link; the older entry's cell becomes a no-op". A cell's queue
only builds up while a request for that category is in flight, which is exactly when a scorekeeper taps quickly.
- **Two "+" taps** become `add 2`, linked to the second entry. Ctrl+Z removes the pending `add 2` (§6.5: "undo of a pending op
  removes it locally"), so both taps are gone. The first entry is a no-op, so redo restores only one of them.
- **Typed 7, then "+"** becomes `set 8`, linked to the "+" entry. Ctrl+Z removes `set 8`, so the typed 7 is lost as well, and its
  entry is skipped from then on.
- **If the coalesced op was already sent,** undoing the second entry sends `add −1`. The first press, or the typed value, can then
  never be undone.

Undo then neither moves one step at a time (R59) nor takes back exactly the person's own step (R61).

**Fix:**
- Keep one op per undo entry in the queue.
- Fold a cell's consecutive queued ops into one change only when the request is built. Keep an `expect` set on its own, as now.
- Undo of a pending op removes only that op. Each entry's `applied` follows the request that carried its op.
- Store tests: two taps then undo, and a typed value then "+" then undo, each while a request is in flight.

#### N8. §2.4 leaves out the owner's Finalize, which becomes possible on every reported league game and strands the result (§2.4, B1) (MAJOR, confidence 60%)
**Problem (verified):**
- Who can finalize:
  - `finalizeResults` is offered when the viewer may update the game, the status is COMPLETE and the game is not recorded
    (`GameCapabilityServiceImpl.java:352`).
  - `finalizeGameResults` moves COMPLETE → FINALIZED with no league check (`GameLifecycleServiceImpl.java:133-149`).
  - Owners, editors, group admins and league admins may update (`game.yaml:52-61`).
- **Today:** a reported, never-started league game stays SCHEDULED, so Finalize is not offered.
- **After B1:** the game is COMPLETE, so they can finalize a result the other side has not confirmed. After that:
  - confirm and dispute are refused, because `isReportableStatus` excludes FINALIZED;
  - void is refused, because it needs `confirmedAt`;
  - standings count only confirmed or forfeited games (`GameResultRepository.java:25-40`), so the game never counts;
  - only an owner unfinalize gets the game out again.
- Started-and-ended league games have the same hole today. B1 makes it the usual case, because most league games are never
  started in the app.

**Fix:**
- Refuse FINALIZE, in both the capability and the service, while the game has an unconfirmed result row: a league result is
  finalized by confirmation.
- Add a Finalize row to §2.4, and a case to `ReportedGameWithdrawIntegrationTest`.

### S3.3 Minor

| # | Section | Finding | Recommendation |
|---|---|---|---|
| n14 | §9.2 sink lifecycle (MINOR, 55%, suspected) | The fix still leaves a window. `Flux.defer(() -> sink(gameId).asFlux())` fetches the sink, and the subscriber attaches a moment later. If another subscriber leaves in between, its `computeIfPresent` clean-up counts zero subscribers and removes the sink. The newcomer then attaches to a sink that is no longer in the map (it stays alive, since auto-cancel is off), gets its started event and catch-up, and receives nothing after that. So the claim "a sink cannot be removed under a subscriber that has fetched it" does not hold. | Keep a per-game count: increment it inside `sinks.compute` when fetching, decrement it in `doFinally`, and remove the sink only at zero. |
| n15 | §9.6, §3.1 (MINOR, 50%) | The revision gate checks the snapshot's game, but the page loads the game and the stats in parallel (`Promise.all`), and the catch-up probably does too. If the stats are read before a removal and the game after it, the snapshot passes the gate with the deleted row in it. The roster hides that row, but if the player rejoins, the old numbers come back. | When applying a snapshot, ignore its rows for players who are not on that snapshot's own roster. |

### S3.4 Owner question: Q6 refined

**Q6 (refined).** The flag can only tell whether a game was started in the app, not whether it was played, and most league games
are never started in the app: the captains just report a result. Under the provisional answer, a dispute or void of a game that
really was played also puts it back to "scheduled". Its stats are then hidden until someone reports again. Is that acceptable?
*Options:*
- (a) As designed: dispute and void both go back to scheduled.
- (b) Only a dispute goes back to scheduled. A void keeps the game complete, as today, because a confirmed result was almost
  certainly played.
- (c) Neither goes back. Instead, a league admin may reschedule a complete game that has no result.

*Recommendation:* (b).
