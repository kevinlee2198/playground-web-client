# Adversarial review: W2a "Log a Game You Played" client design

Reviewed: `design.md` in this folder, against `requirements.md`, the client at this worktree (`main`), the backend SDL (`playground-backend/src/main/resources/graphql/*.graphqls`), backend `plan-B2a-1.md` / `plan-B2a-2.md` (Client follow-up, Behaviour changes) and backend `design.md` §10–§11.

Paths: `C:` = this client worktree, `B:` = `playground-backend/`, `SDL:` = `B:src/main/resources/graphql/`. Design citations are `§n` plus line numbers in `design.md`.

Counts: **2 Critical, 10 Major, 11 Minor.**

---

## Critical

### C1. The wider error selection breaks every score save on every game (W2a-3)

- **Attacks:** §8.5 "Wider error selection" (design.md:961) together with the fragment list at design.md:941-946.
- **Evidence:**
  - The fragment list includes `{ __typeName: "UserNotFoundError", userId: true }` (design.md:943).
  - The design adds that list to `updateTeamParticipant` and `updateParticipantScores`. Those actions call `updateGameParticipant` (`C:src/app/[locale]/game/participant-actions.ts:144-169`) and `updateGameParticipants` (`:371-396`).
  - Their unions have no `UserNotFoundError`: `UpdateGameParticipantResult` and `UpdateGameParticipantsResult` (`SDL:game.graphqls:1213-1214`).
  - In GraphQL an inline fragment on a type that can never be in the union is a validation error ("Fragment cannot be spread here as objects of type … can never be of type UserNotFoundError"). The whole operation is refused.
- **Scenario:** W2a-3 merges. A scorekeeper in a live basketball game presses Save on the score.
  - `updateParticipantScores` returns a top-level validation error. Its message is toasted raw (`participant-actions.ts:398-400`) and nothing is saved.
  - The same happens to every score edit on every game, live and planned.
  - It also breaks W2a-1's "Add Score" on logged games, which opens these same forms.
- **Smallest fix:**
  - Use one error list per union, not one list for all of them:
    - `addGameParticipant` and the two `add*ToTeamInstance` unions keep the full list.
    - `updateGameParticipant(s)` get `[errorFragment, invalidInputErrorFragment, PlayerNotAddableError{userIds}, PlayerLeftGameError{userIds}]`.
  - Add one `validateOperation("mutation", …)` test per changed action. The helper already exists (`C:__tests__/helpers/schema-contract.ts:18-23`; M1).

### C2. The "added you" notification belongs to no pull request, and the selection the design gives for it is invalid

- **Attacks:** §3 (design.md:152), §9.4 "Notifications" (design.md:1034) and the W2a-1 row (design.md:1400).
- **Evidence:**
  - The backend PR table makes "notification rendering" part of W2a (`B:.claudedoc/0109-log-played-game/design.md:761`). Requirement T1 needs it.
  - Nothing in the client renders or selects `AddedToGameNotification`. A search of the whole worktree finds it only in `design.md`. The client `schema.graphqls` does not have the type either.
  - The design makes its own change conditional on an "AddedToGame PR". That PR is not on `main` and is not one of the seven.
  - The selection the design specifies, `game { id sportType startDate startDay }`, would sit in `notificationInlineFragments` next to `GameStartedNotification.game` and `GameInvitationReceivedNotification.game` (`C:src/lib/graphql-fragments.ts:357-374`).
    - Those two fields are `Game!` (`SDL:user.graphqls:228, 249`).
    - `AddedToGameNotification.game` is nullable `Game` (`SDL:user.graphqls:237`).
    - Two fields with the same response name and different nullability cannot be merged. This is the same trap the `embedUrl` aliasing already works around (`graphql-fragments.ts:51-55`).
- **Scenario A, built as written:** the notifications query and the notification subscription both fail validation. The bell is empty for every user.
- **Scenario B, not built:** Priya is tagged. Her notification renders as `FALLBACK_CONTENT` (`C:src/components/notification/notification-item.tsx:85-87`), with no text and no link. T1 fails.
- **Smallest fix:**
  - Put AddedToGame rendering explicitly into W2a-1, or into a W2a-0.
  - Select it under an alias: `addedToGameGame: { __aliasFor: "game", id, sportType, startDate, startDay }`, plus `addedBy` (nullable).
  - Render the fallback copy when `game` or `addedBy` is null.
  - Add a `validateOperation` test on the notifications query and the notification subscription.

---

## Major

### M1. No schema sync before W2a-1, and no test checks the new selections against the schema

- **Attacks:** Status line (design.md:3), §16.1 test table, §21 order.
- **Evidence:**
  - The design "assumes `schema.graphqls` matches the backend SDL". It does not.
    - `C:schema.graphqls` has `GameRecording` and `logGame`.
    - It has no `selfRemovedUsers`, `PlayerLeftGameError` or `AddedToGameNotification`. The last sync was B2a-2b, commit `d88f846`.
  - The schema-contract helper builds from `git show HEAD:schema.graphqls` (`C:__tests__/helpers/schema-contract.ts:5-10`) and is already used in six test files.
  - §16.1 never uses it. `build-log-game-input.test.ts` only snapshots the query string, and a snapshot cannot catch C1 or C2.
- **Scenario:** W2a-1 adds `selfRemovedUsers` to `gameQueryFields`. W2a-3 selects `PlayerLeftGameError`.
  - Either the contract tests fail against HEAD, or, with no contract tests, nothing catches C1 or C2 before production.
- **Smallest fix:**
  - Add **W2a-0**: `npm run schema:sync` after backend B2a-2c, as its own commit.
  - In §16.1, require a `validateOperation` case for every new or changed selection:
    - `gameQueryFields`;
    - the subscription;
    - the six card and list selections;
    - `logGame`;
    - each participant mutation;
    - the notification fragments;
    - the search route's `searchUsers`.

### M2. The unsaved-changes guard never arms, and it arms on forms the user never touched

- **Attacks:** §7.2 "Unsaved changes" (design.md:467), §11 "Dirty state" (design.md:1117), §5.3 default-date replacement (design.md:364), §7.6 draft restore (design.md:746).
- **Evidence:**
  - `useUnsavedChangesGuard({ when: form.state.isDirty && !savedRef.current })` reads form state during render.
  - TanStack Form's `useForm` re-renders its host only for `isSubmitting`. Reactive reads need `useStore` or `form.Subscribe`, as `create-game-form.tsx:214` already does.
  - Separately, the design changes values programmatically while the user is idle:
    - on mount it does `setFieldValue("date", localToday)` when the local day differs from the cookie zone's day;
    - on `restore=1` it restores the draft.
  - Both mark the form dirty with no user action. TanStack's `isDirty` also never goes back to false.
- **Scenario 1:** Dev types three guest names and taps the navbar "Games" link. `when` is still `false`, because the form root has not re-rendered since mount. No dialog appears and the entries are lost (L6).
- **Scenario 2:** A user in UTC-8 opens the form at 5 pm. The server's UTC day is already tomorrow, so the client replaces the date. The user touches nothing, taps Back, and gets "Discard this game?" on a pristine form.
- **Smallest fix:**
  - Use `const dirty = useStore(form.store, s => !s.isDefaultValue)`.
  - Compute the client's default date inside the client `defaultValues`, with `useState` lazy init and the prop as fallback, instead of `setFieldValue`.
  - After a restore, call `form.reset(restoredValues)`, so the restored values become the defaults and the guard is armed only by later edits. Re-arm explicitly with a "restored" flag if the restored form must count as dirty.

### M3. The history sentinel makes every `router.replace` the design relies on leave a stale form entry, and an entry pushed without user activation can make Back skip past the form

- **Attacks:** §11 item 3 (design.md:1111-1115), §2 E4 `router.replace` (design.md:87), §7.6 step 5 (design.md:729-730), R1, Q3.
- **Evidence:**
  - The hook pushes a duplicate entry "when `when` first becomes true" and never removes it.
  - Every later `router.replace` replaces the **sentinel**, not the form's own entry:
    - E4 "Log It Instead": history becomes `[/game, /game/plan, /game/log]`. Back from the log form returns to a fresh **plan** form. The design says it returns to the choice (design.md:87), and E2 requires that.
    - Save success: `[…, /game/log, /game/123?t=…]`. Back returns to a blank log form. The design says `replace` "keeps Back from returning to a submitted form" (design.md:730).
  - Chromium's history-manipulation intervention marks an entry skippable when a page adds history entries without user activation. The design pushes in exactly that state on `restore=1`, and with M2's mount-time `setFieldValue`.
  - Back can then skip the original `/game/log` entry and land on `/game`. The popstate URL differs, so no dialog opens, and the soft navigation fires no `beforeunload`.
  - That is the session-ended path, where the entries matter most.
  - The fallback, "fall back to draft restore" (design.md:1382), does not say what is stored, where, when it is offered, or what happens to `requestId`.
- **Smallest fix:**
  - Give the hook a `release(): Promise<void>` that does `history.back()` and resolves on the matching `popstate` while the sentinel is on top.
  - Call it before every programmatic leave: the E4 replace, Save success, and Discard.
  - Push the sentinel only from a user-activated event: the first `input`/`change` or `pointerdown` inside the form, never from an effect.
  - Specify the fallback now, as the same `sessionStorage` draft as §7.6:
    - written debounced on change;
    - offered with an inline "Restore your unsaved game?" `Alert` on mount;
    - restoring brings back its `requestId`.
  - Add a three-engine Playwright case for restore, then Back.

### M4. The form's own Back button and the navbar search navigate past the guard

- **Attacks:** §11 item 2, "including the navbar and the form's own Back button" (design.md:1108); §2 "`BackButton` to `/game`" (design.md:62-63).
- **Evidence:**
  - `BackButton` is a `<button>`, not an anchor, and it takes no href (`C:src/components/game/back-button.tsx:12-35`).
    - It calls `router.back()` only when `document.referrer` is same-origin.
    - Otherwise it calls `router.push("/games")` (`:16-20`).
    - `document.referrer` does not change on App Router soft navigations. In any tab opened from a bookmark, a typed URL or another site, the Back button takes the `router.push` branch.
  - The navbar search navigates with `router.push` (`C:src/components/search/navbar-search.tsx:59,68,85`; `mobile-search-overlay.tsx:111`).
  - The anchor listener sees none of these, and soft navigation fires no `beforeunload`.
- **Scenario:** Dev opens the app from his home-screen bookmark, goes to /game, then Log, fills the form, and taps "← Back". He lands on /games with no prompt, and his entries are gone. E2 and L6 both fail, and Back did not return to the choice.
- **Smallest fix:**
  - Give `BackButton` an optional `href`, rendered as an i18n `Link` (an anchor), and pass `href="/game"` on `/game/plan` and `/game/log`. The capture listener then covers it.
  - Have the guard export `confirmNavigation(go: () => void)`.
  - Wrap the two search `router.push` calls with it, or hide the navbar search on the two form routes.

### M5. The sticky Save bar sits under the fixed tab bar on phones, and the FAB covers it until W2a-7

- **Attacks:** §7.1 item 8 (design.md:448-450), X1 and L8. The FAB change is scheduled in W2a-7 (design.md:1406).
- **Evidence:**
  - The signed-in mobile `TabBar` is `fixed inset-x-0 bottom-0 z-40`, about 4 rem tall. It slides back in whenever the user scrolls up (`C:src/components/playground/tab-bar.tsx:59-68`), and the body reserves `pb-16` (`C:src/app/[locale]/layout.tsx:71`).
  - A `sticky bottom-0` bar with no z-index stays pinned to the viewport bottom, so whenever the tab bar is shown it is drawn on top of **Save Game**.
  - `isFabPage` returns true for every `/game/*` (`C:src/components/playground/new-game-fab.tsx:11-15`). The FAB (`z-50`, bottom-right) overlaps the right end of the bar from W2a-5 until W2a-7.
  - Playwright's click at 320 px would hit "element intercepts pointer events".
- **Smallest fix:**
  - Offset the bar: `bottom-[calc(4rem+env(safe-area-inset-bottom))] lg:bottom-0`, following the tab bar's hidden state through `useScrollDirectionContext`.
  - Alternatively, hide the tab bar on `/game/log` and `/game/plan`.
  - Move the `new-game-fab.tsx` change into **W2a-5**.

### M6. Pressing Enter in any text field submits the whole log form and can save a half-entered game

- **Attacks:** §7.1, "Everything sits inside one `<form noValidate>`" (design.md:428); §8.1 combobox; §7.6.
- **Evidence:**
  - HTML implicit submission: Enter in a text input (team name, guest search, location) submits a form that has a submit button. On phones the keyboard's Go key does the same.
  - The BaseUI combobox selects on Enter only when an item is highlighted. The design does not set `autoHighlight`, so after typing "Jamie" with nothing highlighted, Enter falls through to the form.
  - The defaults are already valid for team sports: Side 1 has You, Side 2 is named "Team 2", PUBLIC, no score (design.md:457; the SDL allows a team side with a name and no players).
- **Scenario:** Dev picks basketball 5-on-5, renames Team 1 to "Shirts" and taps Go. `logGame` saves a game with only Dev in it.
  - The `requestId` is now spent and the game is public.
  - With accounts already added, those friends are notified of a game that was half entered.
- **Smallest fix:**
  - Stop implicit submission: in a form-level `onKeyDown`, call `preventDefault` on Enter when the target is an `input` other than a button. Alternatively, make Save `type="button"` and call the submit handler directly.
  - Set `autoHighlight` on the player combobox, so Enter picks the first suggestion or the guest option.
  - Use `enterKeyHint="next"` (or `"done"`) on text inputs.

### M7. A tennis game logged without `bestOf` reads back as best of 0, so Add Score and score editing refuse every set

- **Attacks:** §7.3 "`bestOf` … tennis: 4–5 sets → 5, otherwise null (server default 3)" (design.md:580-583); departure D4 and its stated reason (design.md:1329); §9.3 Add Score "opens the existing per-sport score form, which is unchanged" (design.md:1014).
- **Evidence:**
  - There is no server default:
    - `GameMetadataServiceImpl.createGameMetadata` stores `r.bestOf()` as given (`B:…/core/service/impl/GameMetadataServiceImpl.java:150-156`).
    - The column has no default (`B:…/db/migration/V1__initial_schema.sql`, `best_of INTEGER`).
    - The converter returns `0` for null (`B:…/converter/sport/tennis/TennisGameMetadataToTennisGameMetadataGraphQLDto.java:14`).
  - The score block passes `tennisBestOf` unchecked (`C:src/components/game/game-score-block.tsx:121-125`). The form then validates with `.max(bestOf, …)` (`C:src/components/game/scoreboard/tennis-score-form.tsx:80-86`): with 0, every set count fails "Cannot exceed 0 sets".
  - D4's reason is also wrong. The backend never checks sets against `bestOf`: `updateTeamMetadata` and `updateIndividualMetadata` only check the sport key (`B:…/ParticipantMetadataServiceImpl.java:285-308, 448-471`). INVALID_SCORE means a sport mismatch only.
  - The real constraint is the client edit forms' `max(bestOf)`.
- **Scenario:** Sam logs a tennis singles match with "Skip, No Score", then taps Add Score. Every set he enters gives "Cannot exceed 0 sets", so L4 fails for tennis.
  - A three-set match logged with a score can never be corrected afterwards.
  - Planned tennis games created without the advanced option are affected the same way today.
- **Smallest fix:**
  - `best-of.ts`: always send tennis `bestOf`, 5 when there are 4–5 sets and 3 otherwise.
  - In `game-score-block.tsx`, treat `tennisBestOf < 1` as 3, and bound the form by `Math.max(bestOf, existingSets.length)`.
  - Restate D4's reason as "keeps the logged sets editable in the score form".
  - For pickleball and volleyball, define "sport default" as the score block's fallback (3 and 5, `game-score-block.tsx:139-158`). The server has none.

### M8. "Who has stats" misses stats saved after the page loaded for five of six sports, so the organizer deletes them without the C3 dialog

- **Attacks:** §8.4 (design.md:897-913), R3, §18 "C3 'has stats'", and the Add Players question (Q7 and D15).
- **Evidence:**
  - Only basketball has a live stats event: `BasketballStatsSavedEvent` (`SDL:game.graphqls:1337-1341`).
  - The other sports' lists are the initial props, frozen at page load (`C:src/components/game/live/game-detail-client.tsx:248-257`).
  - A player's own stats save revalidates their page, not the organizer's.
- **Scenario:** Dev opens his logged tennis doubles game at 9:00. At 9:30 Priya enters her own stats from her phone (ST1). At 9:40 Dev removes Priya from the side, because he meant to move her.
  - `usersWithStats` has no entry for her and `maybeMore` is false, so there is no dialog.
  - B2a-2b deletes her stats irreversibly (`B:plan-B2a-2.md:1612`), and the backend's own plan relies on this dialog to warn on that two-call move (`:1591, :1613`).
- **When the inference is wrong:**
  - Stale for every sport except basketball: false "no stats", which is harmful.
  - A player who cleared their own stats still has a row: false "has stats", which is harmless.
  - More than 50 rows: covered by `maybeMore`.
- **What the user loses:** that player's stats, with no warning.
- **Smallest fix:** on recorded games, always show `RemovePlayerDialog` when the target is an account. That is the alternative already in §18, and it costs one dialog where nothing is lost.
  - Use neutral copy: "Remove {name}? Any stats recorded for them here will be deleted."
  - Or, at click time, run a one-row stats query for `{ gameIds: [id], userIds: [target] }` and decide from that.
  - Shipping Add Players in W2a is then independent of the inference. P14 itself does not need this screen until W2c or W3 (no self-removed person can exist on a new log form), so Q7 stays a pure product choice.

### M9. Edits made after an unknown outcome are dropped silently, and the "two tabs" protection does not exist

- **Attacks:** §7.6 "Why one `requestId` …", bullets "Concurrent duplicate (two tabs …)" and "Edited after an unknown outcome" (design.md:737-738).
- **Evidence:**
  - Replay returns the first saved game for `(recorder, requestId)` (`B:plan-B2a-1.md:207`).
  - After a network failure whose save actually committed, the user corrects the form and presses Save again.
    - The server returns the first game. The client toasts "Game saved" and lands on it.
    - The corrections, such as an added friend, a fixed score or a changed visibility, are gone with no signal. The requirement's core rule (§14) is "no failure loses what the user entered".
  - Two tabs each run `useState(() => newRequestId())`, so they have **different** ids. The unique index does not make the second call return the first game: two games are saved. The design states the opposite.
- **Smallest fix:**
  - Keep the single id, but record `outcomeUnknownSnapshot = values` when the action throws.
  - If a later success comes back for an id that had an unknown outcome and the values changed since, land with a different toast: "This game was already saved before your last changes. Check it and edit if needed."
  - Correct the two-tab bullet, and list "same game logged in two tabs" with the accepted duplicates (requirements §18).
  - Raise the trade-off (silent loss against possible duplicate) to the owner, or close it with the toast above.

### M10. The time-zone refresh fires in every Playwright test on three browsers, and in front of every first-time link viewer

- **Attacks:** §5.2 `TimeZoneSync` (design.md:353-356), R2, §16.2.
- **Evidence:**
  - Every Playwright context starts with no `tz` cookie. The fixtures set only the auth cookie (`C:tests/fixtures/auth.fixture.ts:121`) and `playwright.config.ts` sets no `timezoneId`.
  - From W2a-1 on, every page of all 375 tests runs `router.refresh()` right after hydration:
    - a second RSC render;
    - a second round of MSW-served queries through testProxy;
    - server-formatted times that change mid-test.
  - The new specs assert hero times under `timezoneId` (design.md:1307). An assertion made before the refresh reads the UTC rendering.
  - In production, the first visitors to a shared `?t=` link are first-time visitors almost by definition. Each one sees the timed hero time jump after load, and the server renders the page twice.
- **Smallest fix:**
  - Have the base fixture add `tz` matching the context's `timezoneId` (or `UTC`) by default.
  - Add one dedicated spec that clears the cookie and asserts the single refresh.
  - In `TimeZoneSync`, skip the refresh when the page has no server-formatted times. A cheap option is a `data-server-tz-sensitive` marker rendered by the hero and the cards.
  - For timed values in the hero, consider a client `<LocalTime>` that formats after mount, which makes the refresh unnecessary.

---

## Minor

### m1. Input validation in server actions: what the design says about enums is true, but object keys are the larger injection surface

- **Attacks:** §7.3 security note (design.md:515-518), B-10.
- **Verdict on the designer's claim:** confirmed, and wider than stated.
  - `createGame` wraps client strings in `EnumType` at `C:src/app/[locale]/game/actions.ts:61, 94, 128, 132`.
  - `updateGame` does the same at `:186, 193, 202, 209, 217, 222, 246, 250`.
  - The design misses `loadMoreGames`: `filters.sportType`, `filters.gameStatus`, `sort.field` and `sort.direction` at `:476, 479, 524, 525`, all from the client.
- **The larger hole:**
  - `jsonToGraphQLQuery` emits **object keys raw** (`node_modules/json-to-graphql-query/lib/jsonToGraphQLQuery.js:30-31`).
  - So any client object that reaches `__args` can inject. Examples today:
    - `updateParticipantScores` passes `e.metadata` straight through (`participant-actions.ts:356, 365`);
    - the new `addPlayersToSide({ userIds: [{"x: 1) { … } y(": 1}] })` could do the same.
- **Impact:** the injected operation runs with the caller's own token, and `getAccessToken` already hands that token to the browser for the WebSocket. So this is hygiene, not privilege escalation. The required skill (`.agents/skills/vercel-react-best-practices/rules/server-auth-actions.md`) still asks for validation.
- **Fix:**
  - Give `removeMe`, `addPlayersToSide` and `loadGameMedia(…, token)` wire schemas:
    - positive-integer ids;
    - `userIds` 1–100;
    - token through `parseShareToken`.
  - Use `z.object` (strip) and never `.passthrough()`, `looseObject` or `z.record` in a wire schema.
  - Derive "me" in `removeMe` on the server.
  - Validate `logPrefillSchema.sport` with `z.enum`, not `in` (the existing `type in SportType` pattern accepts `"toString"`).

### m2. The session-ended draft can be restored by another account, is not versioned, and Sign In triggers the browser's leave prompt

- **Attacks:** §7.6 "Session ended" (design.md:742-748).
- **Problems:**
  - The draft (other people's `UserRef`s, guest names, caption, location, `requestId`) is restored into whoever signs in on that tab. `self` then resolves to the new account.
  - Scenario: a shared tablet. Dev's session ends and Alex signs in. Alex's restored form now contains Dev's friends and saves as Alex, notifying them.
  - `signIn.oauth2` is a full-page navigation while the guard is dirty, so `beforeunload` shows "Leave site?" on top of the action the user chose.
  - An unversioned draft restored after a deploy that changes `LogGameFormValues` (W2a-5 to W2a-6 adds `score`) is not validated (skill rule `client-localstorage-schema`).
  - `getAuthHeaders` also returns `{}` on a transient Keycloak failure (`C:src/lib/graphql-request.ts:83-89`), so "Your session ended" can be the wrong diagnosis.
- **Fix:**
  - Store `{ v: 1, userId, mode, gameId?, savedAt, values, requestId }`.
  - Restore only when `userId` matches, and validate with the form schema.
  - Disarm the guard before `signIn.oauth2`.
  - Clear the draft on sign-out.
  - Key the draft by mode and game so W3's record mode never restores into the log form.

### m3. Some departures and owner questions are filed in the wrong place

- **D9 scope:** §9.3 shows the participant list to signed-out viewers on **every** game (design.md:1016). Today it is hidden on all games (`game-detail-client.tsx:228-230`).
  - Q2 asks only about logged games, so the change to planned public games is a product and privacy decision the owner was never asked.
  - Limit it to `isLogged`, or widen Q2.
- **Q8 and Q9 are not owner questions.** The SDL fixes the 50-player cap, and deriving best-of is an implementation detail (fix it per M7). State both as decisions.
- **The unknown-outcome trade-off (M9) is a product question** that sits unasked inside §7.6.

### m4. After a share link is replaced, the address bar and link viewers keep the dead token

- **Attacks:** §6, Q1 (design.md:412-414, 1430).
- **Problems:**
  - When a member makes the game PRIVATE and then PUBLIC again, the reducer merges the new `shareToken`, but the address bar keeps the old `?t=`. Copying the address bar, which is Q1's whole rationale, shares a dead link.
  - Link viewers do not subscribe. Their Copy Link keeps copying the dead token, and media load-more returns `null` silently.
- **Fix:**
  - On a `shareToken` change, `router.replace(gameHref(game), { scroll: false })` when the URL holds a `t`.
  - When `loadGameMedia` returns null for a link viewer, show "This link no longer works" instead of nothing.

### m5. Gaps in the error mapping

- **Attacks:** §7.4 table, §8.3.
- **Gaps:**
  - No row for an unknown `__typename`. It must map to `saveFailed` and be logged; `errorFragment` keeps `message` available.
  - `removeMe` maps every failure to "Couldn't remove you. Try again."
    - `TeamInstanceNotFoundError`, `ParticipantNotFoundError` and `UserNotFoundError` after a removal in another tab mean it is already done, and retrying never helps.
    - Treat them as success and navigate.
  - INVALID_TIME_ZONE: the browser can report `Etc/Unknown`, and the backend refuses offsets (`B:plan-B2a-1.md:195`).
    - The message says "check your device settings", but nothing on the page lets the user correct it.
    - Fall back to sending the server-validated cookie zone, or offer a zone picker. At minimum keep the entries and say so.

### m6. The date limits come from the cookie zone, and one time-zone test depends on the Node version

- **Date input limits:** `min`/`max` come from `todayInZone(cookieTz)` on the server (design.md:363-366), but only the default value is fixed up on mount.
  - On a first visit in UTC+14, `max` is yesterday local until the refresh lands, so the native picker cannot select today.
  - Derive `min`/`max` on the client from the same state as the default.
- **Test:** `time-zone.test.ts` expects `isValidTimeZone("+05:00")` to be rejected (design.md:1266). Runtimes implementing ECMA-402's offset time zones accept it in `Intl.DateTimeFormat`, so the test depends on the Node version.
  - Also require `/^[A-Za-z][A-Za-z0-9_+\-/]*$/`, or membership in `Intl.supportedValuesOf("timeZone")` plus `UTC`.

### m7. The size estimates are low, and a better order by risk exists

- **Attacks:** §21.
- **Sizes:**
  - W2a-2 moves the ~350-line per-sport stats block out of `page.tsx` (`C:src/app/[locale]/game/[id]/page.tsx:156-477`). That is about 700 changed lines before any new work, so ~850 is low.
  - W2a-5 (two schemas, builder, error mapper with ~20 rows of tests, action, six components, draft, spec) is realistically 1,800–2,500 lines. It is already over the "M–L (~1000)" it claims, so "W2a-5 and W2a-6 can't be merged" understates the problem.
  - Split W2a-5 into a pure layer (schemas, builder, errors, action; unit tests only) and the form UI.
- **Order:** add W2a-0 (M1). Build and prove `useUnsavedChangesGuard` on the existing create form early, as its own PR. Then Q3's fallback is decided before the flow is built, not discovered in the last PR.
- **W2a-5's unlinked route:** it is reachable by URL by any signed-in user. It is protected like any page (session on the page and in the action, backend rate limit and block checks), which is acceptable. Its only defects in the gap are M5 and the missing guard.

### m8. Two fetches on the game page could be one request

- **Attacks:** §9.2 step 3 (design.md:994).
- `me { id }` and `game` go out as two parallel `authQuery` calls. Each calls `getSession` and `getAccessToken`, so an expired token starts two refreshes at once.
- Put `me { id }` into the game document: one request, one refresh.
- The stats queries could be one document as well.

### m9. Small gaps in the search and Add Players components

- **Attacks:** §8.1 and §8.5.
- The existing `searchUsers` selection has no `profilePicture` (`C:src/components/search/actions.ts:26-34`), but the items show avatars. Add `profilePicture: profilePictureThumbnailFragment` in the route handler.
- Singles "Add Player" lets the organizer pick several chips. Cap the picks at `2 − sides`.
- `SHARE_TOKEN_PATTERN` can be `{22}`: backend tokens are exactly 22 characters (`B:plan-B2a-1.md:826,831`).

### m10. Loading the score fields with `next/dynamic` adds a delay on phones

- **Attacks:** §1 `bundle-dynamic-imports`, §7.2.
- The two score-field components are small. Loading them on demand adds a network round trip and a Skeleton flash at the moment a phone user picks a sport, and the fields fail if the connection drops after page load.
- Import them statically, or prefetch on hover or focus of the sport radios.

### m11. The Remove Me dialog can unmount during a live update

- **Attacks:** §8.3.
- If `RemoveMeDialog` renders inside the team roster row, the live `TeamRosterUpdatedEvent` and the participant event (throttled 300 ms, `C:src/hooks/use-game-subscription.ts:145-151`) can remove the row while the dialog is open.
- Focus then drops to `<body>` (X7).
- Hoist the dialog to the `TeamCard` or list level. Capture `shareToken` and `viewerGameRole` before calling the action; the design already does this for `shareToken`.

---

## Checked and found sound

- **`logGame` selection and input:**
  - All six `LogGameResult` members exist (`SDL:game.graphqls:1203`).
  - The selected fields exist with the stated types: `userId: ID!`, `userIds: [ID!]!`, `retryAfterSeconds: Int!`, `field: String` / `code: String!` (`SDL:errors.graphqls:25-93`).
  - No two selected fields share a response name with different nullability.
  - The `LogGameInput`, `GameStartInput`, `GamePlayerInput @oneOf`, `LogGameSportInput` and `LogGameSideInput` shapes match `SDL:game.graphqls:1036-1093`.
- **Error codes, field paths, replay order and rate-limit placement in §7.4** match `B:plan-B2a-1.md` D4, D5, D7 and D8 (`:195-261`).
  - Replay is scoped by recorder (`:207`, `:594`), so a restored foreign `requestId` cannot fetch another person's game.
- **Game fields:** `game(id, token)` (`SDL:schema.graphqls:151`) and `origin`, `startDay`, `recording { recordedBy: User, recordedAt: DateTime! }`, `scoreRecorded`, `selfRemovedUsers`, `shareToken` (`SDL:game.graphqls:305-324`) exist with the nullability §4.1 assumes.
  - `shareTokens` exists on every stats filter input (`SDL:statistics.graphqls:9` and the others), with the 20-token and 22-character limits.
- **The subscription gating** that the backend requires to ship with `?t=` (`B:plan-B2a-1.md:1248`) is in W2a-2 together with the links.
- **Where the share token can leak:**
  - The browser's default referrer policy already sends only the origin to other sites.
  - Embeds set `referrerPolicy="no-referrer"` (`C:src/components/game/embed-player.tsx:46`), and media links use `rel="noopener noreferrer"` (`game-media-item.tsx:145, 222, 257`).
  - The repo has no analytics or error reporter. The token is in no cache key.
  - `React.cache` is per request, and dynamic pages are not stored in a shared cache.
  - The token reaches a page only when the server returned it to that viewer.
- **The time-zone cookie on the server:**
  - The `[locale]` layout already reads `headers()` (`C:src/app/[locale]/layout.tsx:51`), so reading a cookie adds nothing dynamic.
  - `NextIntlClientProvider` inherits `timeZone`, so server and client format alike.
  - A forged value is validated and only changes the forger's own rendering.
  - `i18n/request.ts` sets no time zone today (`C:src/i18n/request.ts:5-15`), so D10's reason is true.
- **People search through a Route Handler:**
  - The proxy matcher excludes `/api` (`C:src/proxy.ts:7`).
  - A route handler that calls an external service already exists (`api/geocode/search/route.ts`).
  - Server actions are queued one at a time, so the stated reason holds.
  - Search already excludes the caller and blocked accounts (`B:…/PlaygroundUserServiceImpl.java:145-151`), and follow-only boosting (D2) is verified at `:68`.
- **Other claims about the current code:**
  - `update-game-form.tsx:149` always sends `startDate`, so the W2a-2 recorded branch is needed.
  - The null-participant guard is already on `main` (`individual-participant-list.tsx:131`, `game-detail-client.tsx:189`).
  - The guest filter is at `individual-participant-list.tsx:45-49`.
  - The FAB claim (`new-game-fab.tsx:11-15`) is correct.
  - The reducer replaces participant edges from `event.game`, so a "Former player" side stays after a self-removal event.
- **Departures and owner questions:**
  - D1, D2, D3, D5–D8 and D10–D17 have true reasons and break no requirement anyone depends on, apart from D9's scope (m3).
  - D4's decision should stay, with its reason corrected (M7).
  - Q1 and Q3–Q7 are product questions in substance.
- **Playwright engine traps in §16.2:**
  - The clipboard stub works on all three engines.
  - Native inputs are filled with `fill()`.
  - WebKit avatars are asserted by text.
  - `timezoneId` is set per describe.
  - CI runs three browsers.
  - The Firefox `wheel` trap is not exercised by this feature.
- **Later slices:**
  - W2b (guest group in `PlayerSearch`, `guestId`, the note reusing `RemoveMeDialog`), W3 (`mode="record"`) and W4 (the `cardRelative` style) attach without rebuilding.
  - W2c will need to extend `LogSide` and `LogPlayer` with existing-participant ids, which is an addition, not a rewrite. The draft key must be separated by mode (m2).

---

## Re-check of the revision

Re-checked on 2026-12-10 against the revised `design.md` (about 1,920 lines). For each finding I read the §25 row, then checked the sections it names against the client code, the installed `@tanstack/react-form` / `@tanstack/form-core` sources, the backend SDL and `plan-B2a-1.md`. Design line numbers below refer to the revised file.

These rulings were taken as given:

- C2 and M1 are closed by client #128, which is not yet in this checkout.
- On a recorded game, an organizer's removal always confirms (D16, Q4).
- The unchecked enums and raw keys in the existing actions are a separate PR (§24).
- Unknown outcomes are designed around what the SDL allows, with B-11 requested.

**Counts:**

- Original findings: **22 closed, 1 partly closed (M2), 0 open.**
- New findings: **0 Critical, 1 Major, 7 Minor.**

### Status of the original findings

| Finding | Status | Evidence |
|---|---|---|
| C1 | Closed | §8.5 (design.md:1164-1183) keeps one list per union, and the existing update actions keep their selections (:1200). `AddGameParticipantResult` and `AddUsersToTeamInstanceResult` both contain all five selected members (`SDL:game.graphqls:1211, 1218`), and §16.1 adds `validateOperation` for each. |
| C2 | Closed (ruling) | #128 renders it under the `addedToGame` alias. W2a-1 only adds `startDate startDay` inside that alias (design.md:387), with a fragments test (:1591). |
| M1 | Closed (ruling) | #128 syncs the schema. §16.1's schema-contract table (design.md:1583-1595) covers every new or changed selection. |
| M2 | **Partly closed** | `useStore` makes `dirty` reactive (design.md:584-586). But the specified `form.reset` for values the form sets itself is undone on the next render by `useForm`'s own `formApi.update(opts)` (new N1). |
| M3 | Closed | The entry is pushed only from `onInputCapture`/`onChangeCapture`/`onClickCapture` (design.md:1381), and `release()` runs before every programmatic leave (:1387-1390). The fallback is fully specified (:1393-1398), and the guard ships alone in W2a-2. There is a direction gap on Forward (new N7). |
| M4 | Closed | `BackButton` gets an `href` that renders a `Link`, and its button form goes through `confirmNavigation` (design.md:80-84). Both searches are wrapped (:1379). No other `router.push` in shared chrome exists (`grep router.push src/components`: only page-level components). |
| M5 | Closed on phones | The tab bar and FAB are hidden on the form routes, and the FAB change ships in W2a-13 with the first form route (design.md:103-107). On desktop it causes a regression (new N3). |
| M6 | Closed | The form-level Enter handler, `autoHighlight`, Enter rules for the search, and `enterKeyHint` are in design.md:547-552 and :1033-1039, with tests at :1618-1619. |
| M7 | Closed | `bestOf` is always sent (design.md:715-724). `tennisBestOf < 1` becomes 3, and the form is bounded by `Math.max(bestOf, existingSets.length)` (:726), shipped in W2a-1. Pickleball and volleyball `bestOf` are nullable in the SDL (`game.graphqls:159, 176`) and already default when null (`game-score-block.tsx:137-158`). |
| M8 | Closed (ruling) | Removal always confirms on recorded games (design.md:1118-1135), with copy that is true either way. |
| M9 | Closed (ruling) | `savedEarlier` plus `SavedEarlierAlert` (design.md:893-913), the two-tab bullet corrected (:908, D21), and Q8 added. One rule inside it is wrong (new N2). |
| M10 | Closed | The fixture sets `tz` (design.md:425, :1633), there is a first-visit spec, and the refresh only runs when `[data-tz-sensitive]` is present (:415). All specs import `test` from `tests/fixtures/test-fixtures.ts` (verified). There is a local-only gap (new N6). |
| m1 | Closed for W2a's actions | Strict wire schemas, `z.enum`, and builders that copy fields by name (design.md:622-651, :1101, :1162, :1274, :1278). The existing actions are in §24 (ruling). |
| m2 | Closed | The draft is versioned, bound to the account, keyed per mode and game, cleared on sign-out, and Sign In disarms the guard (design.md:915-932). Restoring it is broken by N1. |
| m3 | Closed | D9 applies to logged games only (design.md:1084, D9). The old Q8/Q9 are now decisions, and Q8 is the unknown-outcome trade-off. |
| m4 | Closed | The URL is replaced on a token change (design.md:499), and "This link no longer works" is shown (:500, :1278). |
| m5 | Closed | Unknown `__typename` (design.md:768), already-gone counted as success (:1104), and the zone select (:456-460). One server-side path still dead-ends (new N4). |
| m6 | Closed | `min`/`max` are derived on the client (design.md:434), and the test checks the zone against `Intl.supportedValuesOf` (:403-407, :1600). |
| m7 | Closed | There are now 16 PRs, with the guard proved first in W2a-2. One estimate is still low (new N8). |
| m8 | Closed | `me` and `game` are one document, with one stats document per sport (design.md:1237-1254). This creates a new failure mode (new N5). |
| m9 | Closed | `profilePicture` (design.md:1066), capped picks (:1159), and `{22}` (:477). |
| m10 | Closed | Static imports (design.md:590). |
| m11 | Closed | The dialogs are hoisted and the target is captured when they open (design.md:1099). |

**The reviser's two pushbacks hold:**

- **A lazy `useState` for the local date would mismatch on hydration.** The initialiser runs on the server in the cookie zone and again on the client in the device zone. React reports the attribute mismatch and does not patch it. Doing the correction after hydration is right. The mechanism chosen for it is not (N1).
- **A sticky bar sits under the fixed tab bar.** It is positioned against the viewport, so the body's `pb-16` does not lift it. This matches M5.

### New findings

#### N1 (Major). `form.reset` cannot set values for the form: `useForm` puts the prop defaults back on the next render, so a restored draft is wiped and then deleted

- **Attacks:** §5.3 "Default today" (design.md:432-435), §7.2 "Dirty state" (:584-587), §7.6 draft restore (:918, :922), §11 "Arming" (:1371). It also affects W2a-2 on the create form.
- **Evidence:**
  - `useForm` runs `formApi.update(opts)` in a layout effect **after every render**, with no dependency list (`node_modules/@tanstack/react-form/dist/esm/useForm.js:58-60`).
  - `update` first sets `this.options = options`. This throws away the `defaultValues` that `reset` installed (`@tanstack/form-core/dist/esm/FormApi.js:95-96` against `:127-131`).
  - Then, if the new `defaultValues` differ (deep compare) and the form is untouched, `update` writes them back into the values (`:100, :110-111`).
  - `reset` clears field meta, so the form is untouched right after it (`:125-138`).
- **Scenario:** the user's session ends while logging a game, they press Sign In, and they come back to `/game/log?restore=1`.
  1. The form calls `form.reset(draft.values)` and then `setRequestId(draft.requestId)`.
  2. The state change re-renders the form, and the layout effect calls `update` with the page's defaults. The entries vanish from the screen.
  3. The form now equals its defaults, so `dirty` is false. §7.6 says the draft is "removed when the form becomes clean again", so the draft is deleted.
  4. The game the design promises to keep ("Your entries will be kept") is gone. The same happens on **Restore It** after a reload.
  5. The local-date correction is undone the same way: `setToday` re-renders, and the date goes back to the server's day.
- **Why the planned tests miss it:** the Vitest case "the guard is not armed … after a restore" (design.md:1619) passes on this broken behaviour.
- **On the create form (W2a-2):** `defaultValues` holds `startDate: new Date()` inline (`C:src/components/game/create-game-form.tsx:61-64`), so every render installs a new default date.
  - Once any field is touched, the values no longer follow those defaults. `dirty` compares against a later `startDate` and never returns to false.
  - The W2a-2 spec case "typing then clearing leaves with one Back press" (design.md:1650) cannot pass.
- **Smallest fix:**
  - Keep the defaults in state: `const [defaults, setDefaults] = useState(initialDefaultsFromProps)` and `useForm({ defaultValues: defaults, … })`.
  - For every programmatic change, call `setDefaults(next); form.reset(next)`. `update` then sees equal defaults and does nothing.
  - Compute `dirty` against `defaults` from the closure, not `form.options.defaultValues`.
  - On the create form, create `startDate` once with `useState(() => new Date())`.
  - Change the Vitest cases to assert the restored values and the corrected date **after a re-render**, not only that the guard is unarmed.

#### N2 (Minor). Three of the errors the design treats as proof that nothing was saved do not prove it, and FORBIDDEN proves the opposite

- **Attacks:** §7.6, "A union error or a top-level BAD_REQUEST/UNAUTHORIZED/FORBIDDEN proves that no earlier call with this id saved a game" (design.md:895), and "A refusal (any definite error above) … `unknownOutcomeValues` is cleared" (:904).
- **Evidence:**
  - **UNAUTHORIZED and BAD_REQUEST come before the replay check.** `logGame` is guarded by `@PreAuthorize("isAuthenticated()")` (`B:plan-B2a-1.md:232`), and shape rules are Bean Validation on the controller argument, which gives a top-level BAD_REQUEST (`:46`). Both are refused before the service runs, so before the replay lookup.
  - **FORBIDDEN comes from the replay itself.** It is raised when a saved game is found but is no longer readable (`:613-614`; the design's own §7.4 row, design.md:771). So it proves an earlier save happened.
- **Scenario:**
  1. A save ends with an unknown outcome, but it actually committed.
  2. The user edits. By then the session has expired, so Save returns UNAUTHORIZED, and the design clears `unknownOutcomeValues`.
  3. After Sign In and restore, Save replays the first game with `savedEarlier` true, but there is no snapshot to compare with.
  4. The user lands with "Game saved", and the edits are silently missing. This is the case D20 exists to prevent.
  - With FORBIDDEN, every retry with the same id returns FORBIDDEN again, and the user sees "Try again" forever.
- **Smallest fix:**
  - Clear the snapshot only on union errors. Those are produced after the replay check.
  - Keep the snapshot on UNAUTHORIZED and BAD_REQUEST.
  - Map FORBIDDEN to its own message ("This game was saved earlier, but you can no longer open it.") and stop retrying with that id.

#### N3 (Minor). Hiding the tab bar on the form routes also removes the desktop main navigation

- **Attacks:** §2 "FAB and tab bar on the form routes" (design.md:105), D23, R11.
- **Evidence:**
  - On `lg` screens `TabBar` is the static row of Feed, Games, Messages and Profile links under the navbar (`C:src/components/playground/tab-bar.tsx:66-67`, rendered at `layout.tsx:79`).
  - The navbar itself links only to `/` and `/game` (`navbar.tsx:26, 43`).
  - The design has `tab-bar.tsx` return null on `isGameFormPath`. On desktop, `/game/plan` and `/game/log` then lose the section links, and the layout jumps when the user enters or leaves them.
  - Nothing on desktop covers the Save bar, so there is no reason to hide the row there.
- **Smallest fix:** on the form routes, add `max-lg:hidden` to the `<nav>` instead of returning null.

#### N4 (Minor). A time zone the browser accepts but the Next server does not makes "Try again" a dead end

- **Attacks:** §7.3 step 2, "`timeZone` passes the server's `isValidTimeZone` … refused here as `badRequest`" (design.md:637); §7.4 row `BAD_REQUEST` → `saveFailed` (:770).
- **Evidence:**
  - Before submit, the client checks the zone against the browser's own `Intl.supportedValuesOf` (:403-407, :458).
  - The action checks it again against Node's list. The two lists come from different ICU and tzdata versions.
  - When the device zone is in the browser's list but not in Node's, the action returns `badRequest`, which shows `saveFailed`.
  - The zone select is never shown, and retrying never helps.
- **Smallest fix:**
  - Return a distinct failure kind, `invalidTimeZone`, from the wire check.
  - Map it exactly like the backend's `INVALID_TIME_ZONE`: show the zone select and focus it.

#### N5 (Minor). Putting `me` in the game document lets a failed `me` lose the game

- **Attacks:** §9.2 `getGamePage` (design.md:1237-1250), which came from my m8.
- **Evidence:**
  - `me: CurrentUser!` is non-null (`SDL:schema.graphqls:101`) and is `@PreAuthorize("isAuthenticated()")` (`B:…/user/controller/UserController.java:69-71`).
  - `getAuthHeaders` sends no token when a refresh fails for a moment (`C:src/lib/graphql-request.ts:83-89`).
  - When `me` errors, null propagation through a non-null root field makes the whole `data` null.
  - So the game is null, and a signed-in viewer gets `notFound()`, even on a PUBLIC game or with a valid `?t=`.
  - Today the two requests are separate (`C:src/app/[locale]/game/[id]/page.tsx:121-133`), so the game still loads anonymously.
- **Smallest fix:** in `getGamePage`, when `data` is null and the error path is `["me"]`, retry with a `game`-only request and treat the viewer as signed out for that render.

#### N6 (Minor). The test fixture's default `tz="UTC"` brings the extra refresh back on any machine not set to UTC

- **Attacks:** §5.2 Tests (design.md:425), §16.2 fixtures (:1633).
- **Evidence:**
  - `playwright.config.ts` sets no `timezoneId`, so a context without `test.use({ timezoneId })` runs in the host's zone.
  - The fixture writes `tz="UTC"` for those contexts. `TimeZoneSync` then sees the device zone differ from the cookie, rewrites the cookie, and refreshes on every page with a timed date.
  - CI runners are UTC, so CI is unaffected. A developer's WSL zone is often not UTC, so the local chromium loop gets the stray refresh and flaky hero-time assertions M10 was meant to remove.
- **Smallest fix:** set `use: { timezoneId: "UTC" }` in `playwright.config.ts`, so the default context and the cookie agree. The fixture then always mirrors `timezoneId`.

#### N7 (Minor). The pass-through for a clean form cannot tell Back from Forward

- **Attacks:** §11 item 4, "Back while not armed … sees the same URL and calls `history.back()` once more" (design.md:1386).
- **Evidence:**
  - A `popstate` between the form's entry and the guard's entry has the same URL in both directions.
  - Entries are pushed on any first click inside the form (`onClickCapture`, :1381), so a guard entry is often left behind on a form that was never dirty.
  - When the user presses Forward onto that entry, the handler calls `history.back()`, so Forward bounces back to where it was.
- **Smallest fix:** mark the pushed entry (`history.pushState({ ...history.state, __pgGuard: true }, "", location.href)`; Next keeps `__NA`). Pass through only when the `popstate` lands on an **unmarked** entry with the same URL. Landing on the marked entry, which is a Forward, does nothing.

#### N8 (Minor). W2a-13 is still estimated low

- **Attacks:** §21 W2a-13 (design.md:1777), stated at ~1,000 against a cap of about 1,200.
- **What it holds:**
  - the page and `loading.tsx`;
  - `LogGameForm`, and the sport, when (with the zone select and range descriptions), visibility and Save bar sections;
  - the Enter rule, the dirty state and the guard wiring;
  - read-only while saving;
  - the unknown-outcome logic and `SavedEarlierAlert`;
  - the FAB, tab bar and CSS changes, and the strings;
  - the long `log-game-form.test.tsx` list (:1619) and `game-log.spec.ts` with its fixtures.
- **Estimate:** realistically 1,500–1,900 lines.
- **Smallest fix:** move the unknown-outcome handling and `SavedEarlierAlert`, with their tests, into a PR right after W2a-13. The route is unlinked, and retries already never duplicate, so W2a-13 stays safe without it.

### Verdict

**Ready to plan W2a-1.** Nothing new touches W2a-1's scope: selections, `game-date.ts`, cards, hero, the score block's `bestOf` fallback, the reducer, the notification date and the mocks. C1, C2, M1 and M7, which bear on it, are closed.

**Before planning W2a-2, change the design for N1.** In §5.3, §7.2, §7.6 and §11, keep the defaults in state, call `setDefaults` together with `form.reset`, compare `dirty` against those defaults, and give the create form a stable `startDate`. Also fix the Vitest cases so they would catch the revert.

N2–N8 are small and can go into the PRs they belong to:

| Finding | PR |
|---|---|
| N3 | W2a-13 |
| N4 | W2a-9 |
| N5 | W2a-4 |
| N6 | W2a-3 |
| N7 | W2a-2 |
| N2 and N8 | before W2a-13 is planned |
