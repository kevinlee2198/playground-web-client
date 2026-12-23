# Whole-Team Stat Entry in a Grid — Technical Design

**Date:** 2026-12-21 (revised three times the same day)
**Requirements:** `.claudedoc/grid-stat-entry/requirements.md` (R1–R121, S1–S10, Q1–Q12)
**Review:** `.claudedoc/grid-stat-entry/design-adversarial-review.md` (three passes)
**Repositories:** web client (`playground-web-client`), backend (`playground-backend`)
**Status:** Revised three times after adversarial review; owner question open: stat entry by the people who run the game after a result is final.

---

## 0. Summary

- **The grid.** The shared stats table becomes a keyboard-and-touch grid (`StatsGrid`), driven by the existing plain-data stat definitions. The definitions gain `inputs` (what may be typed, and how) and `rules` (limits across fields). No data-grid library is used.
- **Deletions in C2.** All per-player dialogs, the ten `*-stats-form.tsx` files, the six `*-stats-actions.ts` files (their unused bulk actions included) and the "Select user…" picker.
- **Saving.**
  - Saves go through a route handler, `POST /api/games/[id]/stats`.
  - It calls one backend save mutation per category. Each player row in it carries three kinds of change:
    - `set`: typed values; the last save wins.
    - `increments`: tallies, added on the server.
    - `expect`: undo of a typed value, left out and listed in `refused` if someone changed the cell since.
  - Every request carries a `requestId`. It is recorded only when the save applies and is bound to its game and saver, so a retry never applies twice.
  - All of this runs inside a per-row advisory lock.
  - Players hidden by a block (either direction) cannot be saved and are never returned, in queries, events or save responses (R120).
- **Client state.** Stats live in a page-level external store (`useSyncExternalStore`). It holds the server row for each player and, per cell, the person's operations: one per undo step, queued, sent, held because a rule is broken, or failed. A cell's operations are folded together only when a request is built.
- **Live sync.**
  - One generic `GameStatsSavedEvent` carries the rows as the save left them, the changed fields, `savedBy` and `requestId` (sent to the saver only).
  - Game snapshots carry `Game.revision`. A snapshot's stats rows are applied only when its revision is current, and only for players on that snapshot's own roster.
  - A server `GameSubscriptionStartedEvent`, sent once the subscription is really attached, triggers a targeted catch-up (`GET /api/games/[id]/live`).
- **Who may enter stats.** One table: role × game status, with one extra column for "scheduled, with a result reported". It is defined once as exported Cerbos variables, and the reported result reaches Cerbos as a resource attribute. **The game lifecycle is not changed by this feature.**
- **Stats are never hidden.** Existing stats rows are shown read-only whatever the game's status.
- **Rolling numbers.** Numbers roll with a small in-house `RollingNumber`.
- **Errors.** Every failure uses the shared types and outcomes of the error framework (`.claudedoc/graphql-error-contract/proposal.md`, below "the framework").
- **Delivery.** 22 pieces, two of them a lock-step pair (§19).

### 0.1 Changes after adversarial review

**First pass**

| Finding | Where handled / why declined |
|---|---|
| X1 tallies lost, undo races, retries | §7.1 (`set`/`increments`/`expect`/`requestId`), §6.3–§6.5, §10, §17.3, §18. Accepted in full. |
| X2 stale or wrong live state | §9.3 `Game.revision`, §9.4 started event and catch-up, §9.5 merge, §9.6 page snapshots, §9.4 token rotation. The catch-up starts on a server-sent started event, because `connected` fires before the subscription is attached. |
| X3 league games and the status rule | §2. Since the third pass this is an extra table column, not a lifecycle change. |
| M1 server action as transport | §7.2 route handlers. |
| M2 hidden players | §11: rows of a block pair are left out on the server, not shown as `HiddenUser`, because R120 forbids the numbers too. |
| M3 re-created rows | §9.5 compares `(id, version)`; §6.7 removes rows. Assumes a single backend instance (n12). |
| M4 wrong attribution | §9.2 rows as the save left them, plus `changedFields`; §9.5 response diffs. |
| M5 touch re-sort | §6.6: the freeze includes the touch edit session. |
| M6 `content-visibility` | Removed in C2; `CellNote` portalled; measure first, virtualise only if needed (§20 risk 8). |
| M7 overlay editor | §5.2 editor inside the active `<td>`; §14 item 2 corrected. |
| M8 delivery plan | §19. |
| m1–m19 | m1 §8.3; m2 `Long!`; m3 §9.2; m4 `usePrefersReducedMotion`; m5 §8.2; m6 §6.4; m7 §7.6; m8 §6.7; m9 §7.4; m10 §6.6; m11 §7.7; m12 §15; m13 dropped; m14 moot; m15 §9.2; m16 §13; m17 §9.4; m18 §3.3; m19 §5.3. |
| Wrong claims 1–12 | Corrected. The `revalidatePath` count is 41, confirmed by the second pass. |

**Second pass**

| Finding | Where handled / why declined |
|---|---|
| N1 own event settles first | §7.3: the own event settles the request, refusals included. Later HTTP answers for it are ignored. |
| N2 removed player's row | §6.7 roster-driven removal; §9.6 revision gate; n15 closes the remaining race. |
| N3 server rule refusal of a tally | §6.4: held exactly like client-caught breaches, re-queued when valid. |
| N4 undo of unapplied ops | §6.5: undo links per op. Completed by N7. |
| N5 request record | §7.1, §17.3. |
| N6 reported game stuck | Superseded by the third-pass ruling: no lifecycle change (§2). |
| n1–n13 | n1 and n14 §9.2; n2 §7.1; n3 §9.2; n4, n5 §17.3; n6 §6.5; n7 §7.1; n8 §9.3; n9 §11; n10 §9.4; n11 §19; n12 §9.5; n13 §9.4. |
| Over-building | Request-record scheme simplified (7-day retention, no client expiry). The capability cache is kept, because status changes affect `savedBy`. |

**Third pass and ruling**

| Finding | Where handled / why declined |
|---|---|
| Ruling on §2 | §2 rewritten. Removed: `game.completed_by_report`, `REPORT_RESULT`, `WITHDRAW_RESULT`, `markPlayedByReport`, `withdrawReportedResult`, the `CONFIRM_RESULT` change and the league test rewrites. Added: a "SCHEDULED, result reported" column; the Cerbos attribute `game_result_reported`, read through a core port under the save's game lock; stats shown whenever rows exist. B1 is much smaller (§17.1). Verified against the code in §2.4. |
| N7 coalescing merges undo steps | §6.3, §6.5: one queued op per undo entry. Ops are folded only when the request is built, and each op settles with the request that carried it. Store tests in §18.1. |
| N8 Finalize on reported games | Does not arise. Status never changes, so a reported, never-started league game stays SCHEDULED, and Finalize is offered only on COMPLETE (`GameCapabilityServiceImpl.java:352`), as today. The hole the reviewer found for started-and-ended league games (finalize of an unconfirmed result) exists today and is outside this feature. It is listed under found-not-fixed (§16, N13). |
| Q6 refined (dispute or void sends a played game back) | Does not arise. Dispute and void change no status; entry simply closes for a SCHEDULED game whose result was deleted, and the stats stay visible read-only. |
| n14 sink fetched but not yet attached | §9.2: the per-game subscriber count is incremented inside `sinks.compute` when the channel is fetched, and the sink is removed only when it reaches zero. |
| n15 snapshot stats read before a removal | §9.6: a snapshot's stats rows for players not on that snapshot's own roster are ignored. |

### 0.2 Open questions taken (requirements §20)

| # | Taken | What changes otherwise |
|---|---|---|
| Q1 | One column set for everyone (R8) | Columns gain `editorOnly`. |
| Q2 | "+"/"−" and ±1 buttons, as server increments (R64) | Remove tally intents and `increments`. |
| Q3 | Refuse a broken rule, never change the other side | The commit would write two fields. |
| Q4 | `savedBy` only for people who may enter stats | Drop `savedBy`. |
| Q5 | Every account player in every section for anyone-editors | Rows from stats only, plus an add control. |
| Q6 | No team-level W/L/SV rule | A section-level rule pass. |
| Q7 | 0–999 counts, −99–999 signed yards | Limits per field. |
| Q8 | Own row's computed cells roll | `rollKey` from others only. |
| Q9 | Score separate | Out of scope. |
| Q10 | Spectators re-sort live, held while a cell is selected (R24) | Order fixed until reload. |
| Q11 | Break points split | One pair, exempt from the pair rule. |
| Q12 | Sort not in the URL | Search params. |

Design call to show the owner: "+"/"−" on innings pitched adds or removes **one out**.

---

## 1. Facts the design depends on

**Client (verified)**
- Stats are loaded only when signed in, `first: 50`.
- Only basketball stats are live. The subscription keeps the latest event per 300 ms and drops events while the tab is hidden. `onReconnect` fires on every later `connected`.
- The socket closes 30 s before each token expiry.
- `SYNC_FROM_SERVER` replaces `game` wholesale.
- `src/proxy.ts` renews tokens on page `GET`s only and skips `/api/*`.
- `content-visibility: auto` is on every stats section.
- `usePrefersReducedMotion` exists.
- The unsaved-changes guard arms Back only after `onUserInput()`.
- There are 41 `revalidatePath("/[locale]/game/[id]")` calls: 20 in the stats action files, 21 elsewhere.
- `GameStats` returns nothing for SCHEDULED and CANCELLED games.

**Backend (verified)**
- **Stats types and policies.** Stats types have `user: User!`, and their user resolver checks no blocks. Cerbos lets staff write stats in any status. Stats resources get `game_status`, `stat_entry_mode` and `target_user_id` from `ResourceAttributeEnrichers.statisticContext`, built by `AbstractStatisticService` per save and by `GameCapabilityServiceImpl.statEnricher` for `viewerCan`.
- **Results.** A league result is one `game_result` row whose primary key is the game id (`GameResult`, `GameResultRepository`). Report and re-report create or update it; confirm sets `confirmedAt` and finalizes; dispute deletes it; void deletes it and unfinalizes. A forfeit also writes a row (forfeit winner). Casual and logged games never have one.
- **Locks.** Report, confirm, dispute and void all take the game row lock (`findWithLockById`, `FOR NO KEY UPDATE`). Statistic saves take the game `FOR SHARE`, which conflicts with it, so a stats save and a result change on the same game are serialized.
- **State rules.** `GameResultStateRules` derives report, confirm, dispute, void and forfeit from status plus the row. Core (`GameCapabilityServiceImpl`) does not read `game_result`; it is in the league module.
- **Lifecycle transitions.** Finalize is offered only on COMPLETE for non-recorded games. Start and cancel are offered only on SCHEDULED. Reschedule is SCHEDULED-only. League reminders select SCHEDULED games. None of them reads the result row, except reschedule through `GameResultStateRules`, which checks status only.
- **Other.**
  - `StatisticParticipantRemovalHook` deletes rows without a stats event.
  - `GameEventPublisherImpl.subscribe` uses an auto-cancelling multicast sink from `computeIfAbsent`.
  - Stats ids come from pooled sequences.
  - There are no `@Scheduled` jobs.
  - 24 test files (157 calls) use the single-player save mutations.

---

## 2. Who may enter stats: one table (X3, R3, R4, R71, R73)

This feature does not change the game lifecycle. Reporting, confirming, disputing and voiding a result work exactly as today, and no status is added or moved.

### 2.1 The table

| Role (Cerbos derived role) | SCHEDULED, no result | SCHEDULED, result reported | IN_PROGRESS | COMPLETE | FINALIZED | CANCELLED | FORFEITED |
|---|---|---|---|---|---|---|---|
| Runs the game: owner, editor, group admin, league admin | no | yes | yes | yes | **yes** (decided by the owner) | no | no |
| Participant, OPEN mode | no | yes | yes | yes | no | no | no |
| Participant, SELF_REPORT, own row | no | yes | yes | yes | no | no | no |
| Anyone else | no | no | no | no | no | no | no |

- **"Result reported"** means a `game_result` row exists for the game, confirmed or not. On a SCHEDULED game the row is always unconfirmed, because confirmation moves the game to FINALIZED.
- **Archived** leagues and groups refuse every write (`GameWriteGate`, unchanged).
- **Dispute or void** deletes the row as today and changes no status. A SCHEDULED game whose result was disputed is back in the first column, so entry closes. Nothing else happens.

### 2.2 Where the table lives

- **Cerbos.** `cerbos/policies/stat_entry_variables.yaml` defines `exportVariables` named `stat_entry`:

  ```yaml
  staff_may_enter: >-
    request.resource.attr.game_status in ["IN_PROGRESS", "COMPLETE", "FINALIZED"]
    || (request.resource.attr.game_status == "SCHEDULED" && request.resource.attr.game_result_reported)
  player_may_enter: >-
    request.resource.attr.game_status in ["IN_PROGRESS", "COMPLETE"]
    || (request.resource.attr.game_status == "SCHEDULED" && request.resource.attr.game_result_reported)
  ```

  The ten `*_stats.yaml` policies import it: `V.staff_may_enter` on the staff rule, `V.player_may_enter` on both participant rules. Validate with `cerbos compile` on 0.50.
- **The attribute.** `game_result_reported: bool` is added to `ResourceAttributeEnrichers.statisticContext` (a new `RESULT_REPORTED` constant).
- **Where the fact comes from.**
  - A port in core: `core.service.GameResultPresence` with `Set<Long> gameIdsWithResult(Collection<Long> gameIds)`.
  - It is implemented in the league module by `league.competition.service.impl.GameResultPresenceImpl`, using a new `GameResultRepository` query: `@Query("select r.id from GameResult r where r.id in :ids") Set<Long> findIdsByIdIn(...)`.
  - Core declares the port and league implements it, which is the direction Modulith allows (like `GameParticipantRemovalHook` and the finalization hooks).
  - Games with no league never have a row, so the answer is simply "no".
- **The statistic service.** `AbstractStatisticService.convertSaveRequestsToEntities` calls `gameResultPresence.gameIdsWithResult(gameIds)` **after** `gameWriteGate.shareLockGames(gameIds)` and before the Cerbos checks. Report, dispute and void hold the same game row in a conflicting mode, so a dispute racing a save is decided one way:
  - if the save holds the share lock first, the dispute waits and the save is judged on the reported result;
  - if the dispute commits first, the save reads no row and is refused.
- **`viewerCan`.** `GameCapabilityServiceImpl` reads the same port once per capabilities batch (no lock, as for every `viewerCan` read) and passes the fact to `statEnricher`. Its own `!terminal` check on `enterStats`/`enterOwnStats` is removed, since the table covers CANCELLED and FORFEITED. The archived check stays. The schema docs for both flags are rewritten from the table.
- **Live changes.** Report, dispute and void publish `GameResultChangedEvent` (a snapshot event, with `viewerCan` re-read), so grids open and close live.
- **Client.** No status logic for editability; it reads `viewerCan` only (§4.1).

### 2.3 Showing stats (R73 reworded, §2.6)

- **Shown.** The stats section is shown when the game has at least one stats row with a recorded value (R20) of a player on a current roster (any status, CANCELLED and FORFEITED included), or when the viewer has `enterStats || enterOwnStats`. A row of someone who left the game does not count: no team would show it. Nor does a row whose values were all cleared.
- **A failed read** also shows the section, with "Try again". Once a read has failed, the section stays for the rest of the visit: a retry that finds nothing shows the "Stats" heading and "No stats yet", and focus moves to the section, so the answer to "Try again" can be read. This is a small exception to R73.
- **Not shown.** A game with no such rows, no way to enter any and no failed read on this visit shows no stats section.
- **Read-only.** Rows are read-only wherever the table says no. Nothing entered is ever hidden.
- **Default open state:** `enterStats && status !== FINALIZED`.

### 2.4 Lifecycle operations, verified untouched

| Operation | Reads or writes status / result? | Effect of this feature |
|---|---|---|
| Report, re-report | writes the row; publishes `GameResultChangedEvent` | none to the operation; entry opens on a SCHEDULED game (table) |
| Confirm | sets `confirmedAt`; SCHEDULED/IN_PROGRESS/COMPLETE → FINALIZED | none; the FINALIZED column applies |
| Dispute | deletes the row; status unchanged | none; entry closes on a SCHEDULED game; stats stay visible |
| Void | deletes the row; FINALIZED → COMPLETE | none |
| Unfinalize | FINALIZED → COMPLETE | none |
| Finalize (owner) | COMPLETE only | none; a reported, never-started game stays SCHEDULED, so it is not offered (N8 does not arise) |
| Start | SCHEDULED only | none; a reported SCHEDULED game can still be started, as today |
| Cancel | SCHEDULED only | none; stats entered after a report stay visible read-only on the cancelled game |
| Reschedule | SCHEDULED only (status only) | none |
| League reminders | SCHEDULED games | none |
| Forfeit | reportable status, unconfirmed | none; FORFEITED is closed |
| Owner archive | cancels future SCHEDULED games | none; stats stay visible read-only |
| Archived freeze | refuses writes | none; also refuses stats (`GameWriteGate`) |

### 2.5 Tests B1 adds or changes

- **`StatEntryTableIntegrationTest` (new).** One assertion per table cell, through the bulk save and through `viewerCan`. It covers SCHEDULED with and without a reported result, and a dispute that closes entry.
- **`StatEntryResultRaceIntegrationTest` (new).** A stats save holding the game share lock while a dispute waits: the save succeeds and the dispute commits after it. Then the reverse order: the save waits and is refused.
- **`GameCapabilityServiceImplTest`.** `enterStats`/`enterOwnStats` for SCHEDULED with and without a result, FINALIZED for staff and participants, CANCELLED and FORFEITED. The port is mocked.
- **`ResourceAttributeEnrichersTest`** (if present, else in the capability test): the new attribute.
- **`ConfirmFinalizesIntegrationTest.afterConfirm_participantPerPlayerStatCreateDenied_ownerAllowed`** stays true. Moved to the bulk helper.
- **Not changed:** `GameResultServiceImplTest` and the league integration tests, because the lifecycle is untouched.

### 2.6 After a result is final (decided)

The owner decided that the people who run the game (owner, editors, group or league admins) can still correct stat lines on a finalized game without reopening the result. Players' own reports and open entry close when the result is final. This is what the backend already does, and requirements R3, R71 and R74 say so.

- The result itself and the standings are untouched by a stat correction.
- R73: a game shows its stats section when it has stats or when the viewer may enter stats. Stats that exist are always shown, read-only where they can't be changed, whatever the game's status.
- Nothing on the page marks a stat line as corrected after final. If that is wanted later, it is its own piece.

---

## 3. Client architecture

### 3.1 Server and client parts, and what is serialized

| Piece | Kind | Notes |
|---|---|---|
| `app/[locale]/game/[id]/page.tsx` | Server | Game (with `revision`) and every stats category via `loadGameStats`, for every status. |
| `lib/stats/load-game-stats.ts` | `server-only` | `authRequest`, which sends no token when signed out; pages of 100; `Promise.all`; drops non-`User` rows. |
| `graphql/game.graphql` | shared | The `GameLive` fragment: one game snapshot selection for page, subscription and catch-up. |
| `app/api/games/[id]/stats/route.ts` | Route handler (POST) | Save (§7.2). |
| `app/api/games/[id]/live/route.ts` | Route handler (GET) | Catch-up (§9.4). |
| `components/game/live/game-detail-client.tsx` | Client | Store, events, catch-up, leave guard. |
| `components/game/stats-grid/*` | Client | Interactive. |

Serialized: `game`, `initialStats: GameStatsSnapshot`, `currentUserId`.

```ts
type StatsRowNode = BasketballStatsRowFragment | … | FootballSpecialTeamsStatsRowFragment;   // the ten …StatsRow fragments, with a User as user
type GameStatsSnapshot = Partial<Record<StatCategoryKey, StatsRowNode[] | null>>;
```

- **`null`** means that category's read failed; `[]` means it has no rows. C3a's store keeps the two apart.

- **Rows** have `id: string`, `version: number` and `user.id: string`.
- **Keys** of the snapshot are the client's category keys (§4.3).

### 3.2 Components and files

```
GameDetailClient                                   components/game/live/game-detail-client.tsx (changed)
├─ StatsStoreProvider / EditSessionProvider        components/game/stats-grid/use-stats-store.ts, edit-session.ts
├─ <section aria-labelledby="stats-heading">       (only when §2.3 says so)
│   └─ GameStats                                   components/game/game-stats.tsx (rewritten; no content-visibility)
│       ├─ TypographyH2 "Stats", StatsAccessNotice
│       ├─ StatsSection (h3 per baseball/football section)
│       │   └─ CollapsibleStats (heading-wrapped, controlled)   components/game/collapsible-stats.tsx
│       │       └─ StatsGrid                       components/game/stats-grid/stats-grid.tsx
│       │           ├─ StatsGridStatus             stats-grid-status.tsx
│       │           ├─ scroll container → <table role="grid">
│       │           │   ├─ StatsGridHeader         stats-grid-header.tsx
│       │           │   └─ StatsGridRow × n        stats-grid-row.tsx (memo)
│       │           │       └─ StatsGridCell       stats-grid-cell.tsx
│       │           │           ├─ CellEditor      cell-editor.tsx (fine pointer, only while editing)
│       │           │           └─ RollingNumber   components/game/rolling-number.tsx
│       │           └─ CellNote                    cell-note.tsx (Base UI Popover, portalled)
│       └─ TouchEntryBar (one per page, portal)    touch-entry-bar.tsx
├─ StatsAnnouncer                                  stats-announcer.tsx
└─ leave guard dialog                              hooks/use-unsaved-changes-guard.tsx (generalised)
```

**Pure modules:** `lib/stats/{definition,categories,validation,sort}.ts`, `lib/rolling.ts`, `stats-grid/{stats-store,save-queue,grid-layout,grid-navigation,grid-paste,rows}.ts`, `stats-grid/use-row-glide.ts`.

**Beside the grid:** `stats-grid/active-cell.ts` (the active-cell store and its hook), `stats-grid/grid-tooltip.tsx` (one tooltip per grid, shared by all headers and names) and `stats-grid/use-long-press.ts`.

**Deleted in C2a:**
- the ten forms, the six action files and the save input types;
- `__tests__/[locale]/game/stats-save-selections.test.ts`, replaced by `__tests__/lib/stats/selections.test.ts`.

**Deleted in C2b:** `stats-table.tsx`, replaced by `StatsGrid`.

C1 deletes `score-pop`.

### 3.3 Sections and open state (R5, R6, R73, R116, F1, F2, m18)

- **Visibility.** The stats section is shown per §2.3.
- **Baseball and football sections** are shown to anyone with `enterStats || enterOwnStats`, even when empty. Otherwise a section shows only when it has rows with a recorded value of players on a current roster, or when its read failed.
- **`CollapsibleStats` is controlled.**
  - It starts open when `enterStats && status !== FINALIZED`.
  - It opens when `enterStats` turns true live, unless the person collapsed it on this visit.

---

## 4. Stat definitions

### 4.1 Types (`lib/stats/definition.ts`)

```ts
export type InputKind = "count" | "signedYards" | "innings" | "flag";
export type StatRule<N extends string, F extends string> =
  | { kind: "notMore"; parts: readonly N[]; limit: N; code: StatRuleCode }
  | { kind: "atMostOne"; flags: readonly F[]; code: "MORE_THAN_ONE_DECISION" };

export interface StatsDefinition<T, N extends string = NumberStatKey<T>, F extends string = FlagStatKey<T>> {
  category: StatCategoryKey;
  namespace: string;
  columns: readonly StatColumn<T, N, F>[];
  inputs: Readonly<Partial<Record<N | F, InputKind>>>;
  rules: readonly StatRule<N, F>[];
  defaultSort: N | null;
}
```

- **Editability.** A field or flag column is editable if and only if its key is in `inputs`; a pair, if both keys are; computed columns never.
- **Helpers.** `pairRules` derives made ≤ attempted. `statFieldEnum(key)` (C4a) maps to the server enum, and a test checks it against the schema.
- **Names.** `namespace` is the part after `game.stats.`, for example `baseball.batting`. Short labels are in `game.stats.<namespace>`, full names in `game.stats.names.<namespace>` under the same keys, plus one name per half of a pair under its field. A column or half without a name fails `tsc`.
- **Selections.** One `…StatsRow` fragment per category (`lib/stats/*.graphql`). A definition's keys are typed as keys of its fragment, so a column, input or rule naming a field the fragment lacks fails `tsc`.
- **Row editability.** `canEditRow(userId) = viewerCan.enterStats || (viewerCan.enterOwnStats && userId === currentUserId)` (R3, R4, R69).

### 4.2 Columns, inputs and rules (R8, R9, R11, R33, R34, R38, Q11)

Key: ✎ count, ± signed yards, ip innings, ✓ flag, ★ sortable, (s) server-computed, (c) client-computed.

| Category | Columns in order | Rules beyond the pairs |
|---|---|---|
| Basketball | PTS(s)★, AST✎★, REB(s)★, OREB✎, DREB✎, STL✎★, BLK✎★, TO✎, PF✎, FG(s pair), FG%(s), 2PT✎ pair, 2PT%(s), 3PT✎ pair, 3PT%(s), FT✎ pair, FT%(s) | — |
| Volleyball | unchanged | kills + attackErrors ≤ attackAttempts |
| Pickleball | unchanged | — |
| Tennis | ACE✎★, DF✎, 1ST IN pair, 1ST%(c), 1ST W pair, 1ST W%(c), 2ND W pair, 2ND W%(c), BP W pair (breakPointsConverted/breakPointOpportunities), BP W%(c), BP SV pair (breakPointsSaved/breakPointsFaced), BP SV%(c), RET W pair, RET W%(c), WIN✎★, UE✎, PTS✎★ | — |
| Batting | AB✎, H✎★, AVG(s), HR✎★, RBI✎★, R✎★, 2B✎, 3B✎, BB✎, K✎, SB✎, CS✎, HBP✎, SAC✎ | hits ≤ atBats; doubles + triples + homeRuns ≤ hits |
| Pitching | K✎★, IP ip★, H✎, R✎, ER✎, ERA(s), BB✎, HR✎, HB✎, WP✎, PC✎, W✓, L✓, SV✓ | earnedRuns ≤ runsAllowed; at most one of W/L/SV |
| Fielding | unchanged | — |
| Football offence | CMP pair, CMP%(c), PASS YDS±★, RUSH YDS±★, REC YDS±★, PASS TD★, RUSH TD★, REC TD★, INT, SCK, SCK YDS, CAR, REC, TGT, FUM, LOST | fumblesLost ≤ fumbles; receptions ≤ targets |
| Football defence | TOT(c), SOLO★, AST, SCK★, INT★, FF★, TFL, PD, INT YDS±, INT TD, FR, FR YDS±, FR TD, SAF | — |
| Special teams | unchanged; PR YDS± and KR YDS± | — |

**Rule codes.** They are values of the shared `ViolationCode` enum, which B6 adds to the schema. From C4a on, `StatRuleCode` is taken from the generated enum.

| Code | Category | Refused when |
|---|---|---|
| `MADE_EXCEEDS_ATTEMPTED` | every category with pairs | made > attempted, for each pair a person can enter |
| `ATTACKS_EXCEED_ATTEMPTS` | Volleyball | kills + attackErrors > attackAttempts |
| `HITS_EXCEED_AT_BATS` | Batting | hits > atBats |
| `EXTRA_BASE_HITS_EXCEED_HITS` | Batting | doubles + triples + homeRuns > hits |
| `EARNED_RUNS_EXCEED_RUNS` | Pitching | earnedRuns > runsAllowed |
| `MORE_THAN_ONE_DECISION` | Pitching | more than one of win, loss, creditedSave |
| `FUMBLES_LOST_EXCEED_FUMBLES` | Football offence | fumblesLost > fumbles |
| `RECEPTIONS_EXCEED_TARGETS` | Football offence | receptions > targets |

### 4.3 Registry (`lib/stats/categories.ts`, `lib/stats/queries.ts`)

- `StatCategoryKey` is a client union with the values of §9.2's `StatCategory`. That enum is not in the schema yet: B7b adds it, and C3b switches the key to it.
- `STAT_CATEGORIES[key] = { definition, typeName, sectionKey }`. The browser loads it, so it holds no GraphQL documents. C4a adds `statFieldEnum`.
- `STATS_QUERIES[key]` (`lib/stats/queries.ts`) holds the read documents. Only the server loader reads it. C4a keeps `saveMutation` and `saveResponse` out of the registry the same way, in a map only the save route reads.
- `SPORT_CATEGORIES[sport]` lists the categories in section order.

---

## 5. The grid: cells, focus, keyboard, editing

### 5.1 Layout and focus

- **Matrix.** `grid-layout.ts` builds it: a header row, then player rows. Each row has its row header, then one target per column, two for a pair (R13). Every target is its own `<td role="gridcell">`; a pair's two cells touch and sit under one header with `colspan="2"`, so they read as one "3/5".
- **Active cell.** `{ rowKey: "header" | userId, targetId }`, kept in a grid-local external store. A cell listens only to its own key, so a move renders two cells.
- **Focus sets the active cell**, never the other way round: a move focuses the cell, and the grid's one focus listener records it. In the header of a sortable column the focus is on the sort button.
- **Roving tabindex.**
  - While editing, the active `<td>` drops to `-1`, and the editor is the only tab stop (M7).
  - Nothing calls `focus()` on mount or when a grid becomes editable (R109).

### 5.2 Cell states and the editor (R25–R27, R108, M7)

| State | DOM |
|---|---|
| not focused | `<td>` text |
| focused | `<td tabIndex=0>` with the pencil outline |
| editing, fine pointer | `<CellEditor>` inside the active `<td>`, same box, mounted only while editing |
| editing, touch | the entry bar's input; the cell mirrors the draft |

- **Starting to edit.** Typing a digit, a minus (signed) or "." (innings) on a focused cell replaces the value. Enter, F2, double-click or a second click keep the value, with the cursor at the end.
- **Leaving.** Commit runs on Tab, Enter, arrows and blur. At a grid edge, Tab is not prevented; the commit runs on `focusout`.
- **Editor attributes.**
  - `type="text"`, numeric or decimal `inputMode`, `enterKeyHint="next"`.
  - Autocomplete, autocorrect, autocapitalize and spellcheck off, plus the password-manager opt-outs.
  - `aria-label="{player}, {stat full name}"`, `pointer-coarse:text-base`.
- **Filter.** A `beforeinput` filter enforces R31; "/" in a made cell moves to attempted (R15).

### 5.3 Touch (R26, R42–R44, R112, R113, m19)

- **Tap.** A tap starts editing; a tap on a flag toggles it.
- **One input.** The entry bar keeps a single input mounted for the session.
- **Enter** goes to the next cell.
- **Known limitation (C5):** a hardware Enter in a touch session also means "next", and the iOS form arrows have nothing to move to.

### 5.4 Keyboard (R28, R29, R14, R15, R17, R22, R69, R92)

`resolveKey(...)` returns a `GridIntent`: move, startEdit, commit, cancel, clear, tally(±1), toggle, setFlag, sort, undo, redo, copy, release or none.

- **Leaving the grid.** Tab at the edge leaves the grid. Escape releases the next Tab.
- **Tallies.** "+" and "−" tally. In signed cells, "−" starts a negative value instead.
- **Header and paging.** Up from the first row reaches the header, where Enter or Space sorts. Page Up/Down and Ctrl+Home/End work. Ctrl+Home goes to the header's first cell; Page Up stops at the first player.
- **Sorting with the mouse** while a player's cell has the focus leaves the focus on that player and stat, and scrolls it into view (R97).
- **The chosen sort** is kept per team and category while the page is open, also when the team is collapsed and reopened. A reload goes back to the default sort.
- **Undo and flags.** Undo and redo work outside the editor. y/n set flags; Space toggles.
- **Self-reporters** only have targets in their own row.

### 5.5 Paste and copy (R37, R62)

- **Paste.** `parseClipboard` and `mapPaste` place values on the editable targets to the right of and below the active cell. Skipped values are counted by reason.
- **Undo.** One paste is one undo entry, with one op per cell.
- **Copy** writes the cell's raw text.
- **Safari fallback.** `navigator.clipboard.readText()` if Safari does not dispatch `paste` to a `<td>` (check at build time).

### 5.6 Scrolling (R12, R30, R41, R107, R113)

- **Scroll container:** `overflow-auto max-h-[70dvh] overscroll-x-contain` with scroll padding; sticky header, name column and corner.
- **After a move:** `scrollIntoView({ block: "nearest", inline: "nearest" })`. Below `lg`, cells have a bottom scroll margin, so the page's fixed tab bar does not cover the active cell.
- **After a sort:** the focused player's cell scrolls into view. Nothing else scrolls the grid: rows that arrive or reorder on their own leave the scroll position alone.
- **Touch:** scrolling against `visualViewport`, `--stats-bottom-inset`, `touch-action: manipulation`.

---

## 6. State management

### 6.1 The store (`stats-store.ts`)

There is one store per page, created once in `GameDetailClient`, with `save-queue.ts` injected.

```ts
type CellValue = number | boolean | null;
type CellOp =
  | { kind: "set"; value: CellValue; expect?: CellValue }
  | { kind: "add"; by: number };
type Op = CellOp & { id: number; undoEntry: number | null };   // exactly one undo step (N7)

interface CellLocal {
  queue: Op[];                                                  // not sent, oldest first, never merged
  sent: { requestId: string; ops: Op[]; base: CellValue } | null;   // ops carried by the request in flight
  held: { ops: Op[]; problem: CellProblem; text: string | null } | null;   // rule or range breach (N3)
  failed: SaveProblem | null;
}
type CellProblem = { code: "OUT_OF_RANGE" | "INVALID_FORMAT" | StatRuleCode; limit?: number; min?: number; max?: number };
type SaveProblem =
  | { kind: "unknown"; signedOut: boolean }                        // may have been saved
  | { kind: "unavailable" } | { kind: "failed"; reference: string | null }
  | { kind: "signedOut" }
  | { kind: "rejected"; code: ViolationCode | "notAccepted" }
  | { kind: "changed" } | { kind: "noAccess"; reason: AccessLossReason };
type AccessLossReason = "finalized" | "cancelled" | "archived" | "resultWithdrawn" | "notAllowed";
interface ServerChange { seq: number; by: SaverRef | null; self: boolean; version: number }
interface RowView {
  server: StatsRowNode | null;
  locals: ReadonlyMap<string, CellLocal>;
  changes: ReadonlyMap<string, ServerChange>;
  rowChange: ServerChange | null;
  conflicts: ReadonlyMap<string, { by: SaverRef | null; value: CellValue }>;
}
```

API:

```ts
interface StatsStore {
  getRow(category, userId): RowView | undefined;
  subscribeRow / subscribeCategory / subscribeStatus;
  commit(gridId, edits: CellEdit[], source: CommitSource): CommitResult;
  undo(gridId): UndoResult; redo(gridId): UndoResult;
  retry(): void;
  takeRequest(category): BuiltRequest | null;                   // folds ops per cell (§6.3)
  applySaved(category, event: { rows: SavedRow[]; savedBy: SaverRef | null; requestId: string | null }): void;
  applyResponse(category, requestId, outcome: SaveStatsOutcome): void;   // §7.2
  applySnapshot(snapshot: { revision: number; rosterUserIds: ReadonlySet<string>; stats: GameStatsSnapshot }): void;
  onRosterChanged(userIdsOnRoster: ReadonlySet<string>): void;
  beginEdit(key): void; endEdit(key): void;
  loseAccess(reason): void; dismissAccessLoss(): void;
  unsavedCount(): number;
}
```

React bindings: `useStatsRow`, `useCategoryRowIds`, `useGridStatus` and `useUnsavedStats`, each a `useSyncExternalStore` over a per-key listener set.

### 6.2 Displayed value

`display(field)`:
- start from `sent ? sent.base : server[field]`;
- then fold, in order, `sent.ops`, `queue` and `held.ops`. An add treats empty as 0; a set replaces.

Computed columns come from `server` only (R49).

Because a sent cell folds its own ops onto `sent.base`, it never counts its unconfirmed ops twice. Other fields of the row take newer server rows at once (R67), and the sent cell keeps the person's value until its request settles (R66).

### 6.3 One op per step; folding at request time (N7)

- **Commits.** Each commit appends **one** op per cell to that cell's queue, linked to one undo entry. Queued ops are never merged.
- **Building a request.** `takeRequest(category)` folds each cell's queue from the head into one change:

  | Ops folded (in order) | Change sent |
  |---|---|
  | adds only | `increments: by = sum` (skipped if 0, ops still settle as applied) |
  | starting with a set without `expect`, then sets or adds | `set` = the folded value |
  | adds, then a set without `expect` | `set` = the folded value |
  | a set with `expect` | sent **alone** for that field; folding stops before it and resumes in the next request |

  The ops folded into a change move together to `sent.ops`, and the request records which op ids it carried.
- **Settling.** Each op settles with the request that carried it (§7.3).
  - Applied: every carried op is `applied: true`.
  - Refused by `expect`: that single op is `applied: false`.
  - Rule breach: the carried ops move together to `held`, each keeping its own undo link.
  - Rejected `OUT_OF_RANGE`: only add-only changes can hit it, because a change starting with a set is validated exactly by the client. All carried adds become `applied: false`.

### 6.4 Validation and held ops (R38–R40, R110, m6, N3)

- **On commit.** The store checks the row as it would look, using `rowSchema` on display values. A breach of a rule involving the committed field puts that op in `held`, keeping typed text for display, or the op itself for adds; it is not queued. Other cells keep saving.
- **Server rule refusals** (§7.4) move the carried ops to `held` the same way. A tally refused because another tally had not landed yet is re-queued as soon as that one arrives (R64).
- **Re-validation.** Held ops of a row are re-validated on every commit in the row and on every server row applied to it. Ops that pass go back to the queue in their original order, with their undo links (R40).
- **Range on adds.** An add whose result would be below the range is refused before sending: "−" does nothing at 0, and the −1 button is disabled. A server `OUT_OF_RANGE` on an add-only change is a plain rejection (§6.3).
- **Conflict notes** are recorded only for live changes by someone else.

### 6.5 Undo/redo (R59–R62, X1, N4, N7, n6)

- **Entries.** Undo and redo stacks per grid. An entry is `{ cells: { key, opId, kind, by?, before?, after?, applied: boolean | null }[] }`. One commit batch is one entry, with exactly one op per cell.
- **`applied`.** It follows the request that carried the op: `null` while queued, held or sent; `true` when applied; `false` when it ended unapplied (rejected, refused, dropped on access-loss dismissal, removed with its player). Cells with `applied === false` are no-ops; an entry of no-ops is skipped.
- **Undo of a queued or held op** removes only that op from the cell's queue or held list. It never touches a neighbouring op, so a typed 7 followed by "+" and one Ctrl+Z leaves the 7 queued.
- **Undo of an applied add** queues `add −by` as a new op. It removes exactly the person's own step. If someone lowered the number meanwhile so the result would go below the range, the server refuses it with the range text; nothing is clamped (R61 as reworded).
- **Undo of an applied set** queues `set before` with `expect after`. If someone changed the cell since, the server refuses it, the line reads "Can’t undo: {name} changed this since", and undo moves to the next entry.
- **Undo of a sent op** (request in flight) waits for that request to settle, then acts on the outcome above. Further undos go on to older entries meanwhile.
- **Redo** mirrors undo.

### 6.6 Rows and order (R18–R24, R68, R106, R120, M5, m10)

- **Which rows.** `gridRows(...)` intersects every viewer's rows with the roster's `UserRef` ids.

  | Viewer | Rows |
  |---|---|
  | May enter for anyone | every account player on the roster |
  | Self-reporter | own row first ("You"), then players with a recorded value |
  | Others | players with a recorded value |

- **A recorded value** is any value the server sent that is not null. The server's own sums are null when everything they are made of is. Players without one sort to the bottom, whatever the sort.
- **No rows.** "No stats yet", or `empty.noAccounts` for someone who may enter for anyone when the team has guests and no accounts.

- **Freeze.** The order is frozen for every viewer while focus is in the grid, the touch edit session belongs to it, or it has queued or sent cells. It is recomputed afterwards, or on a sort click (R23, R24).
- **Glide.** FLIP with WAAPI, 350 ms, off under reduced motion.
- **Focus.** A defensive restore runs if focus falls to `body`. If the active row is removed, focus moves to the nearest row.

### 6.7 Roster changes (m8, N2)

`onRosterChanged(ids)` runs when an applied game snapshot changes the roster. For removed players it:
- drops their server rows, local cells, marks and conflict notes;
- turns their undo cells into no-ops;
- shows "{player} is no longer in this game, so their unsaved changes were removed." when local cells were dropped.

A player who rejoins:
- **In a game recorded with `logGame`**, the server deleted their stats rows on removal. They start empty, and their new row has a higher id.
- **In every other game** the server keeps the rows. The old row comes back with its old id and a version at least as high.

Either way the client drops a removed player's rows from view, because rows are intersected with the roster (§6.6).

---

## 7. Saving

### 7.1 The backend mutation (after B5 and B6)

```graphql
input SaveBasketballStatsInput {
  gameId: ID!
  """Random id chosen by the caller and kept for every retry of this request. A request already applied for this game by you changes nothing and returns the current rows and its original refusals, whatever the game's state is now. An id used by someone else or for another game is refused (REQUEST_ID_REUSED)."""
  requestId: ID!
  """1 to 200 changes, one per player."""
  stats: [BasketballStatsChange!]!
}
input BasketballStatsChange {
  userId: ID!
  """Values to set. Omitted fields are unchanged; null clears. The last save wins."""
  set: BasketballStatsValues
  """Amounts to add to the current values. An empty value counts as 0. Never with a set of the same field."""
  increments: [BasketballStatIncrement!]
  """Values the fields must still have for this row's set of the same field to apply. A field whose value differs is refused (see refused) and the rest of the row is applied. Null expects an empty value."""
  expect: BasketballStatsValues
}
input BasketballStatsValues { defensiveRebounds: Int offensiveRebounds: Int … }
enum BasketballStatField { DEFENSIVE_REBOUNDS OFFENSIVE_REBOUNDS … }
input BasketballStatIncrement { field: BasketballStatField! by: Int! }
type SaveBasketballStatsResponse {
  stats: [BasketballStats!]!
  """Fields whose expected value no longer held. The rest of the save was applied."""
  refused: [RefusedStatChange!]!
}
"""One field that was left as it is, because its value was no longer the expected one."""
type RefusedStatChange {
  userId: ID!
  """Input field name."""
  field: String!
}
union SaveBasketballStatsResult = SaveBasketballStatsResponse | NotFoundError | NotAllowedError
  | InputViolationsError | ReadOnlyError
```

- **Error types.** The four error types are the shared ones; their SDL is in the framework's section 3.4. In a statistics save they mean:

  | Type | Means |
  |---|---|
  | `NotFoundError(GAME)` | The game is absent or hidden from the saver; the two answers are the same. |
  | `ReadOnlyError(GAME)` | The game, or the league or group it belongs to, is archived. |
  | `NotAllowedError(ROLE_REQUIRED)` | The table in §2.1 says no: one rule decides role and game status together. |
  | `InputViolationsError` | One or more `violations { path code min max }`; nothing was saved. |

- **Violations.** The path starts at the mutation's `input`; list positions are decimal strings.

  | Path | Codes |
  |---|---|
  | `["stats", "3", "set", "hits"]`, a value | `OUT_OF_RANGE` (with `min` and `max`), `INVALID_FORMAT` (innings notation), the rule codes |
  | `["stats", "3", "increments", "1"]`, a step | `OUT_OF_RANGE`, the rule codes, `CONFLICTING_CHANGE` |
  | `["stats", "3", "expect", "hits"]` | `EXPECT_WITHOUT_SET` |
  | `["stats", "3"]`, a whole row | `DUPLICATE`, and `NOT_PART_OF_TARGET`, which also covers a block pair with the saver |
  | `["stats"]` | `TOO_FEW`, `TOO_MANY` (with the limit) |
  | `["gameId"]` | `WRONG_SPORT` |
  | `["requestId"]` | `REQUEST_ID_REUSED` |

- **Broken rules.** One violation per rule, at a field that was sent: a part of the rule if one was sent, otherwise its limit field. At a part, `max` is the value of the limit field; at the limit field, `min` is the total of the parts.
- **Innings.** `by` counts outs. `expect` and `set` are compared and stored in thirds.
- **Before the transaction:** the rules on the input alone (`TOO_FEW`, `TOO_MANY`, `DUPLICATE`, `CONFLICTING_CHANGE`, `EXPECT_WITHOUT_SET`).
- **Order in one transaction (N5):**
  1. Parent share lock → game `FOR SHARE` → `gameResultPresence.gameIdsWithResult` (§2.2) → advisory locks `stats:{resource}:{gameId}:{userId}`, all in one statement. The locks refuse nothing.
  2. May the saver see the game? If not → `NotFoundError`. Then the `requestId` lookup, before any check of rights, state or rules:
     - Same game and saver → duplicate: return the current rows (block-pair filtered) and the stored refusals, also when the game has since been finalized or archived.
     - The id belongs to another saver or game → `REQUEST_ID_REUSED`.
  3. Load rows. Cerbos per row (with `game_result_reported`) → `NotAllowedError`.
  4. League or group archived → `ReadOnlyError`.
  5. The sport fits, and every player is in the game and not a block pair with the saver. Per row: `set` fields whose `expect` holds, then `increments`. Then `recalculate()`, ranges and rules, collecting **every** problem → `InputViolationsError`.
  6. Insert the request record with its refusals. If another request has just taken the id, the method around the transaction catches that one index's failure and answers as in step 2, in a new transaction.
  7. Flush, purge (§17.3), publish after commit.

  Every non-success result rolls the transaction back.
- **Response rows** pass the block-pair filter.

### 7.2 Transport: route handlers (M1)

`POST /api/games/[id]/stats`:
- **Checks.** Origin and `Sec-Fetch-Site` (403), JSON content type, session (401), strict Zod body `{ category, requestId, stats (1–200) }`.
- **Backend call.** `authRequest(SaveBasketballStatsDocument, variables, { signal: request.signal })`, with the category's own document. A session whose token cannot be fetched gives `unavailable`; the request is never sent without a token.
- **Response.** The body is always a `SaveStatsOutcome`, `no-store`: `signedOut` with the 401, `refused(notAccepted)` when another check fails, otherwise `200` with what the framework's reader (its section 7.1) makes of the backend's answer.

  ```ts
  type SaveStatsOutcome = MutationOutcome<{ rows: StatsRowNode[]; refused: { userId: string; field: string }[] }, SaveStatsError>;
  ```

  `SaveStatsError` is the union's four error types with their codes, limits and paths, never `message`. An answer the browser cannot read as an outcome is `unknown`.

`save-queue.ts`:
- **Single-flight per category.** The slot is released when the request settles, by its fetch or by its own event.
- **Timeout.** A 15 s `AbortController`.
- **Requests** come from `store.takeRequest(category)`, with `requestId = crypto.randomUUID()`, and are frozen once sent.

### 7.3 The flow (R45–R49, N1)

1. **Commit.** Parse, validate (§6.4), append one op per cell, record the undo entry, and call `onUserInput()` the first time.
2. **Flush** (microtask). `takeRequest` per category. The folded ops move to `sent` with `base` = the current server value.
3. **Settle.** A request settles on the first of its HTTP response or its own `GameStatsSavedEvent`.
   - **Response:** apply rows (§9.5); settle each carried op (§6.3); mark `refused` fields `changed`.
   - **Own event:** apply rows, and settle each carried op. A sent `expect` set whose field is not in that row's `changedFields` was refused. An `expect` set that applies always changes its field, and every row the saver sent is visible in its own event.
   - Whichever arrives second is ignored. A failure of an already settled request never marks cells.
   - Then flush again if anything is queued.

### 7.4 Failures (R53–R56, m9, n5, N3)

| Outcome | Applied? | Cells | Next step |
|---|---|---|---|
| `unknown`: network error, abort, timeout, or an error without `saved: false`; not settled by event | unknown | `unknown`, "We don’t know yet whether this was saved. Trying again…" | Retry the same request (same `requestId`). Later ops of the category wait. Automatic on `online`, on the started event, and with backoff (1, 2, 4 … 30 s); also the Retry button. No expiry while the tab lives. |
| `unavailable`, `failed` | no | the same names, "Not saved. Trying again…"; `CellNote` shows the reference of a `failed` | as above |
| `signedOut`: a 401 or `UNAUTHORIZED` | no | `signedOut`, "Not saved. Sign in to save your changes." | The sign-in prompt, and no retries until the session is back (below) |
| `rejected`, `InputViolationsError` | no | rule, range and format problems on changes that start with a set, and rule problems on add-only changes → **held** (§6.4). `OUT_OF_RANGE` on an add-only change → `rejected`. Row and request problems → `rejected` | the other ops are re-sent at once as a new request |
| `rejected`, only `REQUEST_ID_REUSED` | no | — | rebuild with a new id once, then treat as `failed` |
| `rejected`, `NotAllowedError` or `ReadOnlyError` | no | `noAccess` | `loseAccess` (§7.6) |
| `rejected`, `NotFoundError` | no | — | the existing not-found state |
| `refused(notAccepted)` | no | `rejected`, "Not saved. Something in this was not accepted." | later ops go on as a new request |

- **Finding the cell.** The client keeps the request it sent, so a violation's path leads to the player and the field.
- **Words.** The client picks them from the outcome, the type and the code (§15). Nobody sees the server's text.
- **"Not saved" only when it is certain.** Once a try of a request ended `unknown`, a later `unavailable`, `failed` or `signedOut` says nothing about that try, so its cells stay `unknown`; while signed out they say "We don’t know yet whether this was saved. Sign in to check." Every typed answer except `NotFoundError` settles it, because the server looks the request id up before it checks rights, state and rules (§7.1).
- **Signing in again (R121).** The person's click on the prompt opens the sign-in in a separate window. The page never redirects: it keeps its cells, its queue and the frozen request. When the session is back, the queue goes on by itself, first with the same request (same `requestId`), then with the later ops. It goes on only for the person the page was opened for (`currentUserId`); if someone else signed in, nothing is sent and the prompt stays.

### 7.5 Status line and cell marks (R50–R52, R60, R91, R114)

- **The line:** "Saving…" (after 400 ms) / "All changes saved" / "{n} changes not saved" / "{n} changes not confirmed yet" (`unknown` cells), with **Retry** and **Go to Unsaved**; **Undo** for 6 s; "Sam updated 3 stats" (editors only); paste summary.
- **No toasts.**
- **Marks** as in §14 item 4. `CellNote` explains held, failed and refused cells.

### 7.6 Losing the right to edit (R56, R71, R72, R74, m7)

- **When it applies.** `viewerCan` flips (snapshot events, `GameAccessChangedEvent`, catch-up). Every grid becomes read-only at once.
- **`loseAccess`:**
  - stops flushing;
  - queued and held ops become `noAccess`;
  - sent requests wait for their answer, and an `unknown` one is retried until it has a certain one;
  - the notice counts queued, held and failed cells, but not `unknown` ones, which keep their own words (§7.4).
- **Reason** (from what the client knows):

  | Condition | Reason |
  |---|---|
  | `gameStatus` FINALIZED | finalized |
  | CANCELLED or FORFEITED | cancelled |
  | `parentArchived` | archived |
  | SCHEDULED, where entry was open (the only cause is a deleted result) | resultWithdrawn |
  | anything else | notAllowed |

- **Signed out is not a lost right (R121).** While the grid waits for the person to sign in again, a `viewerCan` read without their session is ignored: the grid stays editable and its queue waits (§7.4). The catch-up after signing in brings the true `viewerCan`.
- **Notice actions:** **Dismiss** (undo cells become no-ops) and, where allowed, **Reopen Results**.
- **Archived games** show a permanent line (B8 and C4d; R72).

### 7.7 Leaving with unsaved work (R57, R58, m11)

- **Guard.** `useUnsavedChangesGuard` gets an optional `fallbackFocusRef` and copy props. `dirty = unsavedCount() > 0`, and `onUserInput()` is called on the first commit.
- **Collapsing a grid** unmounts only its UI.

---

## 8. Validation

### 8.1 Limits (R31–R35, R110)

| Kind | Accepts | Range |
|---|---|---|
| count | whole numbers | 0–999 |
| signedYards | whole numbers, leading minus | −99–999 |
| innings | whole, `.1`, `.2` | 0–999 |
| flag | y/n, Space, click | — |

### 8.2 Client (`lib/stats/validation.ts`, Zod v4)

- **Parsing and row rules.** `parseCellText`, and `rowSchema` with `superRefine` over the rules. A rule applies only when its limit field has a value; missing parts count as 0.
- **Server problems.** The limit in the words is the violation's `max`. When the path is at the rule's limit field, the client works it out from the merged row (m5).
- **Route handler.** It uses the strict `patchSchema` and `changeSchema`.

### 8.3 Server (B6)

- **Order (§7.1).** Rules on the input alone; may see the game; the request id; allowed; read-only; then the rules below. A repeat of a save that was applied never reaches them. The primary key of `stats_save_request` guards two tries that race each other.
- **Rules.** `StatRule` (sealed), one `RULES` list per entity. `StatRuleChecker.violations(entity)` returns every broken rule; the save turns each into an `InputViolation` with its path, code and limit (§7.1).
- **Innings.** Validated on the raw `Float` (`INVALID_FORMAT`), compared in thirds.
- **CHECK constraints** in V1 for ranges and in-row rules.
- **Shared test table.** `rules.test.ts` and `StatRuleCheckerTest` list the same cases; one integration test per table proves the CHECKs.

---

## 9. Live updates and catch-up

### 9.1 Why one generic event

The event is one thing that happened, and the category is data. One record, resolver and handler cover all ten categories. `BasketballStatsSavedEvent` is deleted.

### 9.2 Schema and resolvers (B7a, B7b)

```graphql
interface PlayerGameStats implements Node {
  id: ID!
  """The player, or HiddenUser for a block pair (such rows are normally left out)."""
  user: GameUser!
  game: Game!
  """Goes up by one on every save of this row. A row with a higher id replaces one with a lower id."""
  version: Long!
}
enum StatCategory { BASKETBALL PICKLEBALL TENNIS VOLLEYBALL BASEBALL_BATTING BASEBALL_PITCHING BASEBALL_FIELDING FOOTBALL_OFFENSIVE FOOTBALL_DEFENSIVE FOOTBALL_SPECIAL_TEAMS }
type SavedPlayerGameStats {
  """The row exactly as this save left it."""
  stats: PlayerGameStats!
  """Fields this save changed (value differs from before), by GraphQL field name."""
  changedFields: [String!]!
}
type GameStatsSavedEvent implements GameEvent {
  game: Game!
  occurredAt: DateTime!
  category: StatCategory!
  """The request id, for its saver only; null for everyone else."""
  requestId: ID
  """Rows you may see, as this save left them. Never empty: an event with no rows for you is not sent to you."""
  rows: [SavedPlayerGameStats!]!
  """Who saved. Null unless you may enter stats in this game, and null when either of you has blocked the other."""
  savedBy: User
}
"""Sent first on every new subscription, once it is listening. Fetch anything you need after it."""
type GameSubscriptionStartedEvent implements GameEvent { game: Game! occurredAt: DateTime! }
```

- **The event record.** `GameStatsSavedEvent(Long gameId, Instant occurredAt, StatCategory category, Long savedByUserId, UUID requestId, List<StatsRowSnapshot> rows)`. `StatsRowSnapshot` is a `common.shared` interface. The statistic module's record carries the immutable DTO, built after flush.
- **Per-subscriber filter.** Before resolution, block pairs are re-read for each event, block-pair rows are removed, and events left empty are not emitted.
- **Field resolvers.** `requestId` only for the saver. `savedBy` per capabilities, which are cached per subscription and recomputed on snapshot and access events, and null for block pairs.
- **Type resolvers.** Explicit `PlayerGameStats` resolver and `GameEvent` cases.
- **Sink lifecycle (n1, n14).** `GameEventPublisherImpl` keeps `ConcurrentMap<Long, SinkEntry>` with `record SinkEntry(Sinks.Many<GameSubscriptionEvent> sink, int subscribers)`.
  - **Fetch.** `subscribe(gameId)` increments the count inside `sinks.compute(gameId, …)`, creating the entry with `Sinks.many().multicast().onBackpressureBuffer(256, false)` if absent, and returns the sink's Flux with `doFinally` attached.
  - **Leave.** `doFinally` decrements inside `sinks.compute` and returns `null` (removal) only at zero.
  - **Why it cannot strand a subscriber.** The count is taken when the channel is fetched, before attachment, so no other subscriber's leaving can remove a sink someone has fetched. Auto-cancel is off, so a sink with a fetched-but-unattached subscriber stays live.
  - **Started event.** The controller emits it from inside a `Flux.create` that has already subscribed to that Flux, then relays.
  - **Falling behind.** Each subscriber has its own buffer of 256 events. One that overflows gets everything buffered, then one `error` (`UNAVAILABLE`), and can subscribe again on the same socket. No event is dropped with the stream going on. If the browser reads nothing for 20 s, the connection drops without an error or a close code.

### 9.3 Ordering game snapshots: `Game.revision` (X2, n8)

- **Storage.** `Game.revision: Long!` lives in `game_revision(game_id PK → game ON DELETE CASCADE, revision BIGINT NOT NULL)`.
- **Bump.** Publishing a game snapshot event registers the game. A `beforeCommit` synchronization bumps all registered games in one statement, in ascending id order, as the last statement:

  ```sql
  INSERT INTO game_revision (game_id, revision)
  SELECT id, 1 FROM unnest(:ids) AS id ORDER BY id
  ON CONFLICT (game_id) DO UPDATE SET revision = game_revision.revision + 1
  ```

  Stats events do not bump.
- **Read.** With the game row (`@Formula`).
- **Client.** Applies a snapshot whose `revision >= current`. `Long` is typed `number` and arrives as one.
- **Lock-order Javadoc:** "… → stats rows (statistic saves: advisory row locks before the rows) → `stats_save_request` → `game_revision` (last, at commit, ascending id)".

### 9.4 Subscription, catch-up and reconnects (R77–R81, X2, n10, n13)

- **Document.**
  - Snapshot events select `game` with the `GameLive` fragment.
  - `GameStatsSavedEvent` selects `category`, `requestId`, `savedBy { id displayName }`, and `rows { changedFields stats { __typename …the ten …StatsRow fragments } }`, without `game`.
  - The started event selects `__typename`.
- **Delivery.**
  - Snapshot events: latest-wins over 300 ms, filtered by revision.
  - Stats events: never dropped. Buffered per row (highest `(id, version)`, latest attribution per field) and flushed per animation frame. Own-request events bypass the buffer. Empty `rows` are ignored.
- **Catch-up.** Every started event calls `GET /api/games/[id]/live` → `{ game, stats }` (`no-store`, non-`User` rows dropped), applied through the reducer and `applySnapshot` (§9.6).
  - After an unplanned reconnect it waits a random 0–2 s first.
  - Every re-attach leads to a catch-up, after an `error`, a dropped connection or the planned 4403 rotation alike.
- **When the subscription ends.** `gameEvents` runs in the framework's shared subscription wrapper (its section 5.2). No `complete` follows an `error`; `complete` alone means the stream ended as intended, and the client does not retry.

  | What arrives | The client |
  |---|---|
  | `error` with `FORBIDDEN` (hidden or absent game, the same for both), `UNAUTHORIZED` or `BAD_REQUEST` | Stops |
  | any other `error` | Subscribes again after 1, 2, 4, 8, 16, then 30 s, each with up to 50 % random time added, at most 10 times in a row, then stops. Wait and count start again only after 60 s live |
  | an event with errors and no usable data | The stream goes on; catch-up |
  | close 4403: the token expired | Reconnects, with a newly fetched token |
  | close 1013 (the token could not be checked), 1006, network loss | Reconnects by itself, asking for the token again. Never a sign-in prompt |
  | close 4401 before `connection_ack`: a bad token | One new token for the socket and one reconnect; a second 4401 stops with the sign-in prompt |
  | close 4401 after `connection_ack`: too many subscriptions | Stops and logs it |

  What the person sees while it is not live is in the framework's section 5.3, with the texts under `common` (§15).
- **No `router.refresh()`.**

### 9.5 Merging server rows (R64–R67, R77, R86, M3, M4)

Per row:
1. **Order.** Compare `(id, version)`; a higher id replaces the row. Ids are text, and as text `"10"` sorts before `"9"`, so compare them as numbers: `BigInt(a.id) > BigInt(b.id)`, with a test for ids 9 and 10. This assumes a single backend instance (n12).
2. **Settle** own requests (§7.3).
3. **Changed fields without a sent op.**
   - Being edited: a conflict note, only for others' live changes.
   - Queued or held op: keep the local value.
   - Otherwise: a `changes` entry, which rolls the cell and tints it unless `self`.
4. **Attribution.** From `changedFields`. Response fields not sent → "someone else". Older events may name an unnamed change.
5. **Computed cells** are driven by `rowChange`.
6. **Held ops** of the row are re-validated.

### 9.6 What a page snapshot or catch-up may overwrite (X2, N2, n15)

Page props from the 21 remaining `revalidatePath` actions are treated like a catch-up.

| Part | Rule |
|---|---|
| whole snapshot | applied only if `revision >= current`, otherwise dropped whole, stats included |
| `game` | replaces live state; a roster change runs `onRosterChanged` |
| stats rows | only rows whose player is on **this snapshot's own** roster (n15); merged by `(id, version)`; never deleted by the snapshot; never touching local ops, sent bases, conflict notes or undo stacks |
| client state | untouched |

A snapshot whose stats were read before a removal, and whose game was read after it, carries a roster without that player, so its stale row is ignored.

---

## 10. Concurrency (R63–R66, S4)

| Situation | Result |
|---|---|
| Different fields, same row | Both kept (S4). |
| Two "+" on the same cell at once | Both count (R64). |
| "+1 made" and "+1 attempted" at once, made = attempted | Both count: the refused one is held and re-queued (N3). |
| Two people type the same cell | The later save wins; all converge within about a second. |
| B types while A saves the cell | B's editor untouched, with a note; B's commit wins (R65). |
| A's change arrives while B's is in flight | B sees B's value until it settles (R66). |
| A undoes a typed value B changed since | Refused, "Can’t undo: B changed this since" (R61). |
| A undoes "+1" after B's "+1" | A's step removed; B's stays. |
| A types 7, taps "+", presses Ctrl+Z while a request is in flight | Only the "+" goes; 7 stays queued (N7). |
| A taps "+" twice, presses Ctrl+Z | One tap goes; redo brings it back (N7). |
| A undoes "+1" after B typed 0 | Refused with the range text (R61). |
| A saves while a dispute of the reported result runs | Decided by the game lock: the save lands before the dispute, or is refused after it (§2.2). |
| Answer lost, retry | Same `requestId`; nothing applied twice. |
| Own event before the response, with a refusal | Refusal shown from the event; later failure ignored. |
| Player removed, rejoins, stale catch-up arrives | Old row gone; stale rows ignored (revision gate, own-roster filter). |

---

## 11. Hidden players (R120, M2, N5, n3, n9)

- **Queries** leave out block-pair rows (B4).
- **Saves.**
  - A save naming a block-pair player is refused (`NOT_PART_OF_TARGET` at the row), exactly like one naming someone who is not in the game.
  - Save responses and duplicate answers are filtered (B6).
- **Events.**
  - Filtered per subscriber before resolution, with block pairs re-read for each event.
  - Events left empty are not sent (B7b).
- **Type.** `user: GameUser!` resolves `HiddenUser` for any other path.
- **Client.** It drops non-`User` rows and intersects rows with the roster.
- **Proof.**
  - Backend integration tests (query, event, save refusal, duplicate path).
  - Browser test `tests/pages/game-detail-hidden-player.spec.ts`: a mocked `HiddenUser` row with marker numbers never appears in HTML, the RSC payload, the catch-up body or cells.

---

## 12. Rolling numbers

### 12.1 Choice

`RollingNumber` is built in-house. `@number-flow/react` is rejected: it spins through intermediate digits (R87) and puts a shadow root in every cell. Check its React 19/SSR behaviour at build time if it is ever reconsidered.

### 12.2 Component

```ts
interface RollingNumberProps { value: number | boolean | null; text: string; rollKey: number; className?: string }
```

- **Steady state** is plain text.
- **Rolling.** A new `rollKey` after mount rolls only the changed digits (WAAPI `transform`/`opacity`, 400 ms). A new roll finishes the current one at the true target first.
- **Fades.** Empty → value and ✓ fade instead.
- **Accessibility.** The one real text node always holds the final value and stays in the DOM; during a roll it is only made invisible, and the animated layer on top of it is `aria-hidden` and cannot be selected. A live region therefore announces the final value once. A roll that is cancelled settles like one that finished, so the text is never left invisible.
- **Off** under `usePrefersReducedMotion()`.
- **Limits.** At most 60 rolls start per frame. No roll on first render.

### 12.3 Where it is used

- Input cells (`changes[field].seq`), computed cells (`rowChange.seq`), `AnimatedScore` and the set and game chips.
- The pop animation is removed (R84). Scores use `inline-block min-w-[2ch] text-center tabular-nums` (R85).

---

## 13. Accessibility

- **Grid.** `role="grid"`, header cells with `scope`, all rows in the DOM.
- **Help text.** `aria-describedby` with the hidden help goes on the active cell the first time focus enters the grid. The same text is in the Keyboard Shortcuts popover.
- **Active cell.** Label "{player}, {stat full name}, {value}" (every cell has it, not only the active one, so it is also right for someone who swipes through the grid), with `aria-readonly` / `aria-invalid` and `CellNote` as its description. The editor sits inside the cell.
- **Headers.** The full name is the accessible name, with a tooltip. Sort buttons are labelled "Sort by {full name}"; `aria-sort` sits on the sorted header.
- **Announcements.** Polite for saves, live changes, summaries and paste. Assertive for failures, rule errors and access loss.
- **Entry bar.** `role="group"`, buttons at least 44 px (48 px for −1/+1).
- **Headings.** h2 → h3 → h4; each trigger is wrapped in its heading.
- **Names.** Truncated with a tooltip that opens only when the name is cut off, `translate="no"` on names a person entered (not on "Players" or an unnamed team), avatars `alt=""`.
- **Tooltips.** Base UI opens them on mouse hover and keyboard focus, not on touch; `use-long-press.ts` adds the long press.

---

## 14. Visual direction, implemented

Within shadcn `base-vega`, the Typography components and the theme variables; no new colours, fonts or radii.

| # | Direction | Implementation |
|---|---|---|
| 1 | The sheet | **Grid:** a `Card` per grid; rows `border-b border-border`; no zebra. **Number cells:** `text-right tabular-nums px-2 text-sm pointer-coarse:text-base`. **Row height:** 36 px; 45 px on touch, so a sort button is 44 px above the header's border. **Name column:** `sticky left-0 z-10 bg-card`, with an edge shadow only when scrolled sideways (`data-scrolled-x`). **New shared style:** `@utility pinned-edge`. |
| 2 | The pencil | **Focus:** `outline-2 -outline-offset-2 outline-ring bg-card`. **Editing:** the editor fills the same `<td>` box (`absolute inset-0 bg-card text-right tabular-nums outline-2 -outline-offset-2 outline-ring`), so nothing shifts or grows. Enter, F2 and double-click put the cursor at the end of the kept value; typing replaces it (R25). **Hover:** `hover:bg-muted transition-none` on editable cells. |
| 3 | Writable vs printed | **Editable:** `text-foreground font-medium cursor-cell` plus hover. **Printed:** `text-muted-foreground font-normal cursor-default`, no hover (R98). **Best-in-column:** `text-primary font-semibold` on the highest value, only when at least two players have a value in the column and those values differ. |
| 4 | State = shape + colour | **New shared style:** `@utility cell-mark`, a corner triangle via `data-mark`. Queued: filled `--accent`. Sent: hollow. Held, failed or refused: `--destructive`, with an icon and text in `CellNote`. **Changed by someone else:** a `::before` layer `bg-accent/15` fading over 3 s (`cell-tint-fade`, no-preference only); under reduced motion a 4 px dot instead. The store clears the mark after 3 s. |
| 5 | Motion budget | Only rolling digits (400 ms) and row glide (350 ms), using WAAPI `transform`/`opacity`. Both can be interrupted and both are off under reduced motion. |
| 6 | Touch entry bar | **Placement:** `fixed inset-x-0 z-50 bg-card border-t border-border`, safe-area padding, `bottom` from `visualViewport`. **Text:** two lines (`TypographySmall font-medium`, `TypographyMuted`). **Controls:** `size-12` −1/+1, "±" on signed cells, Previous/Next/Done. **Errors** go under it. |
| 7 | Words | Sentence-case status text, "…", U+2212 minus, Title Case buttons, no eyebrows. |

---

## 15. i18n keys (`messages/en.json`)

**`common`:** `retry`, `undo`, `dismiss`, `done`, `keepEditing`, `leavePage`, and for every live page (games, chat, notifications) `live.reconnecting` "Not live. Reconnecting…", `live.stopped` "Live updates have stopped", `live.signIn` "Sign in to see live updates". They replace `game.live.connectionLost`.

**`errors` (new, shared; C4a):** the framework's texts for each outcome, type and code that a statistics save can give, with a fallback for a code this build does not know. `Record<ViolationCode, …>` makes the compiler refuse a code without a text. The eight rule texts (§4.2) are under `errors.violation`. The grid overrides a sentence only where it says more, with the keys `grid.errors.*` below.

**`game.stats`:**
- **Removed:** the picker and dialog keys (`selectUser`, `addStatsForUser`, `statsAddedForUser`, `statsErrorForUser`, `addStats`, `editStats`, `saveStats`, `editStatsFor`, `user`, the form strings).
- **Changed:** `noStats` "No stats yet".
- **New:** `player`, `you`, `names.*` per category, and the tennis labels.

**`game.stats.grid` (new):**

```
sortBy "Sort by {stat}"   cell "{player}, {stat}, {value}"   noValue "no value"
status.saving "Saving…"   status.saved "All changes saved"
status.notSaved "{count, plural, one {# change not saved} other {# changes not saved}}"
status.notConfirmed "{count, plural, one {# change not confirmed yet} other {# changes not confirmed yet}}"
status.goToUnsaved "Go to Unsaved"
status.othersUpdated "{name} updated {count, plural, one {# stat} other {# stats}}"
status.othersUpdatedUnknown "{count, plural, one {# stat was} other {# stats were}} updated by someone else"
status.pasteSkipped "{count, plural, one {# value skipped} other {# values skipped}}: {reason}"
status.playerRemoved "{player} is no longer in this game, so their unsaved changes were removed."
paste.notNumbers / paste.outOfRange / paste.notYourRows / paste.noColumn
undo.conflict "Can’t undo: {name} changed this since"   undo.conflictUnknown "Can’t undo: someone else changed this since"
undo.outOfRange "Can’t undo: {stat} can’t go below {min}"
empty.noAccounts "Stats can be kept only for players with an account. Guests need an account first."
selfReportHint "You can change only your own stats in this game."
hints.count / hints.signedYards / hints.innings / hints.flag
errors.outOfRange / errors.innings / errors.playerNotInGame
errors.unknown "We don’t know yet whether this was saved. Trying again…"   errors.notSaved "Not saved. Trying again…"
errors.signedOut "Not saved. Sign in to save your changes."   errors.unknownSignedOut "We don’t know yet whether this was saved. Sign in to check."
changedBy / changedByUnknown / changedTo / changedToUnknown
access.finalized / access.cancelled / access.notAllowed (with the plural count)   access.archived
access.resultWithdrawn "The reported result was withdrawn, so stats can’t be entered until the game is played or a result is reported again. {count, plural, =0 {} one {# change wasn’t saved.} other {# changes weren’t saved.}}"
access.reopen "Reopen Results"
leave.title "You have changes that aren’t saved or aren’t confirmed yet. Leave anyway?"
shortcuts.button "Keyboard Shortcuts"   shortcuts.help   shortcuts.items.*
entry.label / entry.previous / entry.next / entry.add / entry.subtract / entry.toggleSign
announce.saved / announce.liveFocused / announce.liveFocusedUnknown / announce.liveSummary / announce.failed / announce.rule / announce.readOnly
cell.saving / cell.notSaved / cell.notConfirmed
```

---

## 16. Dialog removal, requirements §19, found-not-fixed

| Item | Fixed by | PR |
|---|---|---|
| F1 empty sections hidden | R6 | C2 |
| F2 collapsed while in progress | §3.3 | C2 |
| F3 only basketball live | §9 | B7b + C3b |
| F4 English-only, no checks | §8, forms deleted | B6, C2, C4a |
| F5 entered stats not shown | §4.2 | C2 |
| F6 tennis break points | split | B3, C2 |
| N1 event resolver drops rows | snapshots in the event | B7b |
| N2 subscription drops events | split delivery | C3a, C3b |
| N3 writes in any status | rule table | B1 |
| N4 lost updates | row lock, version, increments | B2, B6 |
| N5 stale derived values | `recalculate()` | B2 |
| N6 "6.3" → 7.0 | innings validation | B6 |
| N7 stats signed-in only, first 50; hidden on SCHEDULED/CANCELLED | `loadGameStats`; §2.3 | C2 |
| N8 revalidate per save | route handler | C4a |
| N9 no access events | `GameAccessChangedEvent` | B8 |
| N10 pitching list name | plain names | B5 |
| N11 reconnect fetches nothing | started event + catch-up | B7a, C3a |
| N12 blocked players' rows sent | §11 | B4, B6, B7b |
| **N13 found, not fixed:** an owner can Finalize a started-and-ended league game whose result is unconfirmed, after which confirm, dispute and void are refused and standings never count it (review N8) | outside this feature; fix is to refuse Finalize while an unconfirmed result row exists | proposed as a separate backend PR |

R75, R76 and R102 are met by the deletions in C2.

---

## 17. Backend schema and data changes

### 17.1 By pull request

| PR | Changes |
|---|---|
| B1 | Cerbos `stat_entry_variables.yaml` and the ten policies (§2.2); `game_result_reported` in `statisticContext`; core port `GameResultPresence` with its league implementation and `GameResultRepository.findIdsByIdIn`; statistic service reads it after the game share lock; capability service reads it per batch and drops its terminal check on the stats flags; `viewerCan` docs; `StatsTestClient` bulk helper; the tests in §2.5; moves 4 stats test files (15 calls) to the helper. No lifecycle change, no migration. |
| B2 | Advisory row locks; `version` (V1) and `@Version Long`; `version: Long!`; `recalculate()`; ordered bulk; 200-row cap; duplicate and not-in-game as `InvalidInputError`; lock-order Javadoc; moves 7 test files (69 calls). |
| B3 | Tennis `break_point_opportunities`, `break_points_saved` (V1). |
| B4 | `user: GameUser!`; game-scoped queries leave out block-pair rows; moves `StatisticGameVisibility` (2 calls). |
| B5 | Single-player mutations removed; bulk ones take plain names; pitching `stats`; moves the last 12 test files (71 calls). |
| B6 | First commit, the server half of the shared types: `InputViolationsError`, `InputViolation`, `NotFoundError`, `NotAllowedError`, `ReadOnlyError` and their enums with the values §7.1 uses, one Java record each with a fixed `message`, and the schema test of their shape. Then §7.1: input shape, field enums, `RefusedStatChange`, the ten unions in their final form, block-pair refusal and response filter, `stats_save_request` (V1), rules, innings, CHECKs (V1). Services keep unchecked exceptions, the one for invalid input with a list of violations; the controllers build the union members and also catch the denial. |
| B7a | Additive: `Game.revision` + `game_revision` (V1) + `beforeCommit` bump; `GameSubscriptionStartedEvent`; sink entries with subscriber counts (n1, n14); `GameEvent` case. |
| B7c | Every change to a game publishes an event and raises `Game.revision`; `GameUpdatedEvent` for changes that no more specific event describes. |
| B7d | Three older races: two managers inviting the same people deadlock; accepting and cancelling one invitation can both succeed; a title edit can turn an ended livestream live again. |
| B7b | `PlayerGameStats`, `StatCategory`, `GameStatsSavedEvent`, per-subscriber filter, capability cache, type resolvers; `BasketballStatsSavedEvent` removed. |
| B8 | `GameAccessChangedEvent` (bumps revision) and `Game.parentArchived: Boolean!`. |

Conventions: no null annotations, `@Autowired` constructors, `_` in derived query names, V1 edited in place, no comments beyond what `comment-sicko` allows.

### 17.2 Tennis break points (Q11)

| Column | Field | Meaning |
|---|---|---|
| `break_points_converted` | `breakPointsConverted` | won, on return |
| `break_point_opportunities` (new) | `breakPointOpportunities` | chances, on return |
| `break_points_saved` (new) | `breakPointsSaved` | saved, on serve |
| `break_points_faced` | `breakPointsFaced` | faced, on serve |

- **Two pairs** (§4.2): on return `breakPointsConverted` / `breakPointOpportunities`, on serve `breakPointsSaved` / `breakPointsFaced`.
- **Old values.** The old form stored return chances in `breakPointsFaced`. They are not carried over.

### 17.3 The applied-request record (X1, N5, n4, n5)

```sql
CREATE TABLE stats_save_request (
    id         UUID        PRIMARY KEY,
    game_id    BIGINT      NOT NULL REFERENCES game (id) ON DELETE CASCADE,
    saver_id   BIGINT      NOT NULL REFERENCES playground_user (id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    refused    TEXT[]      NOT NULL DEFAULT '{}'
);
CREATE INDEX idx_stats_save_request_created ON stats_save_request (created_at);
```

- **Writing.** Only in step 6 of §7.1, after every check. Duplicates count only for the same game and saver.
- **Clean-up.**
  - Cascades on game or user delete.
  - Each save purges a bounded batch of records older than 7 days from any game: `DELETE … WHERE id IN (SELECT id … WHERE created_at < now() - interval '7 days' ORDER BY created_at LIMIT 100 FOR UPDATE SKIP LOCKED)`.
  - No scheduler.
- **Client.** It never expires a request.

### 17.4 Client type updates

- `StatsNode` gains `version` and `user: GameUser`; tennis gains two fields.
- `StatsChange` is new.
- `GameDetail` gains `revision` (C3a) and `parentArchived` (C4d).
- The game-event type split.
- Schema re-sync per client PR that follows a backend PR.

---

## 18. Tests

### 18.1 Client unit (Vitest)

| File | Pins |
|---|---|
| `__tests__/lib/stats/validation.test.ts` | R31–R35, R103, R110 |
| `__tests__/lib/stats/rules.test.ts` | rules, mirrored by `StatRuleCheckerTest` (R16, R38, R40) |
| `__tests__/lib/stats/definitions.test.ts` | R8, R10, R11, R22, R101, field enums |
| `__tests__/lib/stats/selections.test.ts` | documents against `schema.graphqls` |
| `__tests__/components/game/stats-grid/stats-store.test.ts` | **Undo steps (N7):** two "+" taps then Ctrl+Z while a request is in flight removes one tap, redo restores it; typed 7 then "+" then Ctrl+Z keeps 7 queued; fold at request time (adds summed, set+adds → set, `expect` set alone); each carried op settles with its request; undo of a sent op waits for settlement. **Merging and settling:** display fold with `sent.base`; two tally sources both count (R64); `(id, version)`, re-created rows (M3); settle by response first or own event first, each with a refusal (N1); own event then failed response marks nothing. **Removals and snapshots:** roster removal drops server rows; stale snapshot dropped by revision; snapshot rows for players not on its own roster ignored (n15); snapshots never delete (N2). **Held and rejected ops:** server rule refusal held and re-queued (N3); held add keeps its op; `OUT_OF_RANGE` add rejected. **Undo of unapplied ops:** no-op after rejected, refused, dismissed and removed ops (N4); undo of a held op removes only it; undo of "+1" refused by range. **Other:** attribution (M4, n13); conflicts (m6); `loseAccess` counts, including the resultWithdrawn reason (m7); `unsavedCount` (R57). |
| `__tests__/components/game/stats-grid/save-queue.test.ts` | single-flight released on settle; abort; same `requestId` on retry; later ops wait behind an uncertain request; violations re-send the rest; `signedOut` stops the retries, and when the session is back the same request goes first and the later ops follow, but not for another person (R121); after an `unknown` try no later failure says "not saved"; a reused id is rebuilt once; backoff; no expiry |
| `grid-navigation`, `grid-paste`, `rows` tests | R14, R15, R27–R29, R37, R44, R69; freeze incl. touch and spectators |
| `__tests__/lib/rolling.test.ts` | R82, R85, R87, R88 |
| `__tests__/hooks/use-game-subscription.test.ts` | R77, R80, R81, n10; each row of the table in §9.4, waits and count with a fake clock |
| `__tests__/components/game/live/game-live-reducer.test.ts` | revision ordering |
| `__tests__/app/api/games/stats-route.test.ts` | Origin, session, strict body, abort, no token; the outcome for each union member, a 401, `UNAUTHORIZED`, and `unknown` for everything else; no `message` in the body |
| the tests of the shared outcome reader and texts (C4a) | the reader's rows; the fallback for an unknown type and code |

### 18.2 Client component tests

- **`stats-grid.test.tsx`:**
  - editability, including `viewerCan.enterStats` on SCHEDULED;
  - ARIA, with the editor inside the cell;
  - cursor at the end; status line; empty states; "You" row; no autofocus.
- **`game-stats.test.tsx`:**
  - section shown when rows exist on SCHEDULED, CANCELLED and FORFEITED games;
  - hidden with no rows and no entry rights (R73 as reworded);
  - headings; controlled open.
- **Also:** `rolling-number.test.tsx`, `animated-score.test.tsx`.

### 18.3 Browser tests (Playwright: `next.onFetch(answer(Document, …))` for every server-side backend call, the two route handlers' calls included; `page.routeWebSocket` for `gameEvents`)

| Spec | Pins |
|---|---|
| `game-stats-grid-keyboard.spec.ts` | S1, R25, R28–R30, R45 |
| `game-stats-grid-paste.spec.ts` | S2, R37, R62 |
| `game-stats-grid-saving.spec.ts` | R38–R40; Retry with the same `requestId`; a 401 shows the sign-in prompt and keeps the page and its values, and saving goes on once signed in again (R121); offline (S6); leave guard incl. Back (R57); finalize mid-edit (R56); a dispute event on a reported scheduled game closes entry with the resultWithdrawn notice |
| `game-stats-grid-tally.spec.ts` | R61, R64, N3, N7 (two taps and one undo) |
| `game-stats-grid-self-report.spec.ts` | S7, R68–R70 |
| `game-stats-live.spec.ts` | R77, S3; started event → catch-up incl. 4403 rotation; stale page snapshot ignored; player removed and re-added (N2, n15); R65, S5; R24; S8; R81 |
| `game-detail-hidden-player.spec.ts` | R120 |
| `game-stats-touch.spec.ts` | S10, R42, R43, R99, R112, R117 |
| `game-score-roll.spec.ts` | R82–R85 |

Run the bare `npx playwright test` once before each client PR is marked ready.

### 18.4 Backend

| Layer | Tests |
|---|---|
| Unit | `StatRuleCheckerTest`; innings and `expect` in thirds; `recalculate()`; increments; `expect`; `GameCapabilityServiceImplTest` stat flags per table column (§2.5) |
| `@GraphQlTest` | union mapping; `PlayerGameStats` and `GameEvent` resolution |
| Integration | **Entry rules:** `StatEntryTableIntegrationTest`; `StatEntryResultRaceIntegrationTest`. **Saves:** S4; concurrent increments both count; duplicate `requestId`, also after the game was finalized or archived in between; concurrent duplicate; refused requests leave no record; `REQUEST_ID_REUSED`; block-pair save refusal and filtered responses; `expect` refusal; all breaches returned; the whole answer compared for each refusal, with path, code and limit; a hidden and an absent game answer the same; CHECKs; first saves; purge. **Events:** rows as of the save, `requestId` for the saver only, `savedBy`, block-pair filtering and empty events, a block made mid-subscription. **Subscriptions:** the started event comes first; a newcomer keeps receiving when another subscriber leaves during its fetch (n14); one that falls behind gets an `error` after what was buffered, no `complete`, and can subscribe again. **Revision:** per snapshot event; multi-game bump order. **Other:** `GameAccessChangedEvent`; tennis fields. |

---

## 19. Delivery plan

Every PR is green on its own CI. Client CI mocks the backend and validates against `schema.graphqls`, synced from the backend branch the PR follows.

| # | Repo | PR | Contents | Needs |
|---|---|---|---|---|
| 1 | backend | B1 Stat entry rule table | §2.2, §2.5, §17.1 | — |
| 2 | backend | B2 Stats save correctness | §17.1 | B1 |
| 3 | backend | B3 Tennis break points split | §17.2 | B1 |
| 4 | backend | B4 Hidden players in stats queries | §11 | B2 |
| 5 | client | C1 Rolling numbers in the score | §12 | — |
| 6 | client | C2a Stats read path | stat definitions and registry; `loadGameStats` for every status and every viewer; when the stats section and its sub-sections show (§2.3), controlled open state, headings, `content-visibility` removed; dialogs, picker, forms, six action files, their tests and types deleted (entry unavailable locally until C4b). The read-only `stats-table.tsx` keeps rendering the rows | B2, B3, B4 |
| 7 | client | C2b Read-only stats grid | `StatsGrid` replaces `stats-table.tsx`: `role="grid"`, pinned name column and header, rows per viewer, full stat names, empty states, the hidden-player browser test; the navigation half of the keyboard map (move between cells, reach the header, sort, leave the grid), because a grid that arrow keys cannot move through is an accessibility defect | C2a |
| 8 | backend | B7a Game revision and subscription start | additive | B1 |
| 9 | backend | B7c Every game change publishes an event | §17.1 | B7a |
| 10 | backend | B7d Three races in game invitations and livestreams | §17.1; C4b does not depend on it | B7c |
| 11 | backend | B5 Remove single-player stat mutations | §17.1 | C2a |
| 12 | backend | B6 Rules, tallies and safe retries, with the server half of the shared error types | §7.1, §8.3, §17.1, §17.3 | B5 |
| 13 | client | C3a Catch-up and the stats store's read side | revision in reducer and page props, catch-up route, store merge, roster removal, revision gate and own-roster filter; basketball event routed into the store; the shared subscription wrapper with the `error` rows of §9.4, the waits and the count. The rows about closes and tokens come with the framework's live updates piece. Can run beside 10 to 12 | B7a, C2b |
| 14 | backend + client | **B7b + C3b lock-step pair: live stats for every category** | B7b §9.2; C3b subscription document, buffer, attribution | B6, C3a |
| 15 | client | C4a Save path, with the client half of the shared error types | store write side (one op per step, fold at request time, held ops, undo links), `save-queue.ts`, POST route, validation; the shared handler, the text maps with their fallback and the `errors` texts; the grid's side of signing in again (§7.4, §7.6). `MutationOutcome`, its reader, and the sign-in prompt with its window come from the framework's first piece | B6, C3b, framework piece 1 |
| 16 | client | C4b Editing in the grid: **people can enter statistics again** | editor in the cell, the editing half of the keyboard map, tallies, marks, `CellNote`, self-report | C4a |
| 17 | client | C4c Paste, copy, undo and redo | §5.5, §6.5 | C4b |
| 18 | client | C4d Status, access loss and leaving | status line, Go to Unsaved, access notice incl. `parentArchived` and resultWithdrawn, leave guard | C4c, B8 |
| 19 | client | C5 Touch entry | entry bar, tap-to-edit, ±1, ±, `visualViewport`; m19 limitation | C4d |
| beside | client | C3c Live presentation | rolling and tinted cells, glide and freeze, announcer summaries | C3b |
| beside | backend | B8 Access change events | §17.1; before C4d | B7a |

Built: 1 to 8. Elsewhere in this document "C2" means C2a and C2b together.

**Beside the framework.** The grid takes the shared error types from it. One grid piece waits for a framework piece: C4a waits for the framework's first piece (general errors and HTTP), which writes `MutationOutcome`, its reader and the sign-in prompt, and makes the server mark errors with `saved: false`. Where a general error carries no such mark, the reader gives `unknown`, except for a refused sign-in; repeating is safe because of the `requestId`.

**Lock-step pair.** B7b's CI is the backend suite. While both are being built, C3b runs `npm run schema:sync -- <B7b branch>`, and `schema:check` with the same ref, and mocks the new events. Both are merged in the same sitting, B7b first; then C3b syncs again from the backend's `main` before it is pushed, with no other schema sync in between.

**Process.** 22 pieces, counting both halves of the pair. Each task goes implementer → simplifier → comment-sicko → reviewer.

**Separate from this plan:** the backend fix for found-not-fixed N13 (Finalize of an unconfirmed league result).

---

## 20. Risks and open technical questions

| # | Risk / question | Recommendation |
|---|---|---|
| 1 | Phone keyboards and `visualViewport` | Device pass before C5 merges. |
| 2 | Store correctness: ops per step, folding, held ops, settling, snapshots | `(id, version)`, revision gate, own-roster filter, `requestId` settling; the suites in §18.1. |
| 3 | Sink lifecycle and started-event ordering (n1, n14) | Counted entries in `compute`; non-auto-cancelling sink; integration tests. |
| 4 | Revision bump last and in id order | One statement after flush; multi-game test. |
| 5 | Safari `paste` on a `<td>` | Check at build time; fallback. |
| 6 | FLIP on `<tr>` with sticky cells | Three-engine spec; fall back to animating cell contents. |
| 7 | Writes without events do not bump revision | Equal-revision rule keeps page props safe. |
| 8 | Six grids × 60 rows without `content-visibility` | Measure in C2; virtualise only below 60 fps. |
| 9 | Innings tallies in outs | Owner may prefer whole innings. |
| 10 | Per-event block re-read cost | Fine at current scale; cache with invalidation if it grows. |
| 11 | Ids across re-creation assume one instance | Revision gate and roster removal cover removals. |
| 12 | Stats entered after a report and then disputed stay visible on a SCHEDULED game and become editable only once the game is started or reported again | Intended by the ruling; R73's new wording covers it. |
| 13 | After-final staff entry | Decided by the owner: the people who run the game may still correct stat lines (§2.6). |

---

## 21. Alternatives considered

| Decision | Alternative | Why not |
|---|---|---|
| Own grid | MUI X Data Grid | Owner decision. |
| Editor inside the cell | Overlay editor | Breaks grid semantics (M7). |
| External store | Reducer | Re-renders every grid. |
| Route handlers | Server actions | Shared queue, re-render on token refresh, no cancel. |
| Increments, `expect`, `requestId` | Last-write-wins sets | Loses tallies; undo races. |
| One op per undo step, folded at request time | Coalesce in the queue | One undo removed several steps (N7). |
| Own event settles fully | Wait for the HTTP answer | The event holds the full outcome. |
| Server rule refusals held | Dropped | R64 would depend on lock order. |
| "Result reported" column in the entry table | Move reported games to COMPLETE and back (lifecycle change) | Each review pass found a new hole (N6, N8, Q6); it redesigns league results inside a stat-entry feature. |
| `game_result_reported` via a core port | Read `game_result` from core or the statistic module directly | Breaks module boundaries; the port matches existing hooks. |
| Stats shown whenever rows exist | Hide stats on SCHEDULED/CANCELLED | Would hide entered numbers after a dispute or cancel. |
| One generic event with snapshots | Ten events; re-read per subscriber | Duplication; wrong attribution. |
| `Game.revision` side table | `@Version` on `game`; in-memory sequence | Not bumped by most changes, and deadlocks; invisible. |
| Revision gate, own-roster filter, roster removal | Explicit stats removal events | The roster event already exists. |
| Catch-up route on started event | `router.refresh()`; overlapping sockets | Re-render per rotation; second client and dedupe. |
| Catch-up over HTTP | Carry all stats inside the started event | Heavy event on every reconnect, resolved on the socket thread; the HTTP route is reusable and testable. Viable if the extra round trip ever matters. |
| Counted sink entries | `computeIfAbsent` + removal on empty | A sink could be removed between fetch and attach (n14). |
| Block-pair rows left out | `HiddenUser` rows with numbers | R120. |
| In-house `RollingNumber` | `@number-flow/react` | R87, cost. |
| CHECKs and service rules | Service only | Future writers. |
| Bounded purge, 7 days | Scheduled job; 12 h/24 h | Simpler. |

---

## 22. Traceability

| Requirement(s) | Section |
|---|---|
| R1, R2 | §3.2, §5.1 |
| R3, R4 | §2.1, §2.2, §4.1 |
| R5, R6 | §2.3, §3.3 |
| R7 | §3.1, §9.4 |
| R8, R9, R11 | §4.2 |
| R10, R101 | §13, §15 |
| R12, R41, R107 | §5.6, §6.1, §20 risk 8 |
| R13–R16 | §5.1, §5.2, §5.4, §8.2 |
| R17 | §5.4, §6.6 |
| R18–R21, R106 | §6.6, §6.7 |
| R22–R24 | §5.4, §6.6 |
| R25–R27, R108, R109 | §5.1, §5.2, §14 |
| R28, R29 | §5.4 |
| R30 | §5.6 |
| R31–R36, R110 | §5.2, §8 |
| R37 | §5.5 |
| R38–R40 | §4.2, §6.4, §7.4, §8 |
| R42–R44, R112, R113 | §5.3, §14 item 6 |
| R45–R49 | §6.2, §6.3, §7.2, §7.3 |
| R50–R52, R60, R114 | §7.5 |
| R53–R55 | §7.4 |
| R121 | §7.4, §7.6 |
| R56, R71, R72, R74 | §2, §7.6, §17.1 B8 |
| R57, R58 | §7.7 |
| R59, R61, R62 | §6.3, §6.5, §7.1, §7.3 |
| R63–R67 | §6.2, §6.4, §9.5, §10 |
| R68–R70 | §4.1, §5.4, §6.6 |
| R73 | §2.3, §2.6, §3.3 |
| R75, R76, R102 | §16 |
| R77–R81 | §9 |
| R82–R89, R115 | §12 |
| R90, R91 | §7.5, §9.5, §14 item 4 |
| R92–R99, R116, R117 | §5.4, §13, §14 |
| R100, R103, R118 | §15 |
| R104 | §12.3, §14 item 1 |
| R105, R119 | §13 |
| R120 | §6.6, §7.1, §11 |
| S1–S10 | §18.3 |
| Q1–Q12 | §0.2 |
| G1–G4 | §9.2 (G1, G2), §8.3 (G3), §9.4 (G4) |
| F1–F6 | §16 |
