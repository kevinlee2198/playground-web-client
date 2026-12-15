# Review: plan-W2a-2 (unsaved-changes guard)

Reviewed against `a935945` (no code changed yet). I read the plan, design §0, §2, §7.2, §7.10, §8.6, §11, §14, §16, §20 to §25, requirements E2, L6 and X7, the code it touches, and the installed `next` 16.1.6, `next-intl`, `@tanstack/react-form` and `form-core`, `@base-ui/react` and `playwright-core`. I could not run anything.

## Verdict

**Ready after changes.** The architecture is sound and most of the plan's library claims check out (list below). One state-machine hole must be closed in D4 before Task 3 is built: Next rewrites the current history entry and strips the `__pgGuard` mark. The plan's own F7 describes this, and the plan then lets it happen through ordinary UI. Six Major items change test text, gates or claims rather than the architecture.

| Severity | Count |
|---|---|
| Blocker | 1 |
| Major | 6 |
| Minor | 12 |

---

## Blocker

### B1. Next strips `__pgGuard` from the current entry, and nothing in D4 recovers. Discard then fails to leave, and after a save Back needs a dead press.

**Where:** D4 (`pushGuardEntry`, `release` and the `popstate` handler all decide "is the guard entry on top?" by reading `isGuardEntry(window.history.state)`); DC2 (same-page links are deliberately not intercepted); "Could not be determined" 5 and 6.

**Evidence:**
- `next/dist/client/components/app-router.js:37-66`: `HistoryUpdater` runs on every router-state change. Its `replaceState` spreads `window.history.state` only when `pushRef.preserveCustomHistoryState` is true. Otherwise it writes `{ __NA, __PRIVATE_NEXTJS_INTERNALS_TREE }` over the current entry.
- `preserveCustomHistoryState = false` is set by:
  - `router-reducer/reducers/navigate-reducer.js:144`, with no same-URL short-circuit (`:139-159`);
  - `server-action-reducer.js:162`;
  - `refresh-reducer.js:58`;
  - `server-patch-reducer.js:18`.
- The plan's F7 states the consequence itself: "A same-URL `router.push` therefore replaces the marked entry with an unmarked one."

**Triggers on today's `/game`, all with the marked entry on top:**
1. **The navbar's "Create Game" link** (`navbar.tsx:42-47`, visible at `lg`) and the **FAB** on phones. DC2 lets these through on purpose ("lets … the navbar's own 'Create Game' link on /game work"). Next Link then calls `router.push("/en/game")`, the navigate reducer runs, and the mark is stripped.
2. **Any server action that writes a cookie.**
   - `next/dist/server/web/spec-extension/adapters/request-cookies.js:112-115` sets `pathWasRevalidated`, and `action-handler.js:109-112` sends the revalidated header. The client then re-navigates the current URL with `preserveCustomHistoryState = false` (`server-action-reducer.js:162, :186-188, :239-273`).
   - The notification socket calls the `getAccessToken` server action on every reconnect (`graphql-ws-client.ts:37-75`). It closes 30 s before token expiry, so it calls back every token lifetime. When Better Auth refreshes the Keycloak token it rewrites the `account_data` cookie (`nextCookies()` is installed, `src/lib/auth.ts:35`).
   - So a user who stays on the form longer than one access-token lifetime very likely has the mark stripped. The Playwright fixtures forge a 1-hour token, so the spec will never see this.
3. **The skip link** (`skip-nav-link.tsx:6`). It adds a null-state `#main-content` entry with the same path. The plan already lists this as "Could not be determined" 5.

**What goes wrong.** After a strip, the top entry is an unmarked entry with the form's URL.
- **Next input:** `isGuardEntry` is false, so `onUserInput` pushes a second entry. History becomes `[before, own, stripped, marked]`.
- **Back, then Discard:** Back lands on `stripped`. It is unmarked and at `guardHrefRef`, so the dialog opens. Discard calls `history.back()` once and lands on `own`. `releasedRef` is set, so nothing more happens. **The user stays on the form with every entry still visible** after confirming "What you’ve entered will be lost." The next Back leaves without asking, and focus is on `<body>` (DC6 returned `false`). This breaks Review Focus 2 ("Discard … in one step").
- **Save without input after the strip:** `release()` sees no mark and resolves at once without `history.back()`, then `router.push`. History is `[before, own, stripped, game/77]`. Back from the game shows a fresh create form. Its guard mounts with `guardHrefRef = null` (the entry is unmarked), so the next Back lands on `own` and does nothing: a dead press. This breaks Review Focus 5 and GL S9.

**Smallest change to the plan (D4, Task 3 tests, Task 5 spec):**
1. **Track "this mount's guard entry is current" in a ref.**
   - Add `onGuardEntryRef`. Set it true after the push, on a `popstate` that lands on a marked entry, and on mount when the entry is marked. Set it false when a `popstate` lands on the unmarked entry at `guardHrefRef`.
   - In `pushGuardEntry`: if the ref is true and the mark is missing, re-mark the current entry with `history.replaceState({ ...history.state, __NA: true, __pgGuard: true }, "", location.href)` instead of pushing. `__NA` makes Next's patched `replaceState` pass it straight through (`app-router.js:259-261`).
   - In `release`: pop when `onGuardEntryRef.current || isGuardEntry(history.state)`.
2. **After a Discard from Back, keep going back past entries with the same path.**
   - Set a `discardingBackRef`.
   - In the `popstate` handler, while it is set and the landing `pathname + search` equals the form's, call `history.back()` again, at most 10 times. Clear the ref on the first other landing.
   - This also closes "Could not be determined" 5, so it leaves the found-not-fixed list.
3. **Tests:**
   - Vitest (Task 3): "a mark stripped by a same-URL `replaceState({ __NA: true }, "", href)` → the next input pushes nothing, and `release` still pops once".
   - Vitest (Task 3): "Discard after Back skips a same-path hash entry and lands on `/en/before`".
   - Playwright (Task 5): "change, click the navbar 'Create Game', change again, Back, Discard → `/en/games`".
4. **D4 state table:** add the strip rows.

---

## Major

### M1. DC5's "reload onto the marked entry" is wrong: after a reload, Back from the marked entry is a cross-document traversal.

**Where:**
- D4 state table, row "any | mount | … the current entry is marked (reload or Forward onto it)";
- Task 3 test "mounted on a marked entry, Back while armed asks" (its "Catches: reload onto the marked entry losing the guard");
- Task 4 Step 3 (`await guard.release()`).

**Problem.**
- A reload gives the marked entry a new document. The form's own entry below it still belongs to the old, discarded document.
- So `history.back()` from the reloaded entry is a **cross-document** navigation. No `popstate` reaches this document; `beforeunload` fires instead.
- The jsdom test passes only because jsdom keeps one document. It proves the mock, not the browser.

**Concretely:**
- **Clean, then reload, then Back:** the browser reloads a fresh `/en/game` (a dead press with a network round trip).
- **Change, then Back:** the browser's own "Leave site?" prompt appears, not "Discard this game?".
- **Change, then Save** (the worst case):
  - `release()` sees the mark and calls `history.back()`, which leaves the document and loads an empty create form.
  - `router.push("/game/77")` runs only if the 1 s timeout fires before unload.
  - The `beforeunload` listener may still be attached, because `setReleased` happens inside the async transition (`create-game-form.tsx:85`) and its commit races the traversal. If it is, the user gets "Leave site?" after a successful save.
  - The game is saved, but the user ends up on a blank create form. That invites a duplicate.

**Smallest change:**
1. **Tag the mark with a per-document token:** `__pgGuard: DOC_TOKEN`, where `const DOC_TOKEN = \`${Date.now()}-${Math.random()}\`` is set at module scope. Avoid `crypto.randomUUID`, which needs a secure context (design §7.2).
   - `isGuardEntry` compares the token.
   - On mount, a mark with a foreign token is cleared with `history.replaceState({ ...state, __pgGuard: undefined }, "", href)`, so the entry acts as the form's own entry for this document.
2. **In `onBeforeUnload`, return early when `releasedRef.current` is set.**
3. **Rewrite the state-table row and the Task 3 test** as "mounted on a marked entry from this document (Forward)".
4. **Add a Playwright case:** "click inside the form, reload, change, Save → URL `/en/game/game-1`, no `dialog` event".
5. **Record the leftover limit in found-not-fixed:** after a reload, the form appears once more on the way back.

### M2. Playwright cannot observe Chromium's history-manipulation intervention, so DC10, D4 and D9 claim proof they do not have.

**Where:**
- D4 "Why the push happens only in `onUserInput`" ("The Playwright case 'Escape keeps editing …' observes it on Chromium");
- DC10;
- "Could not be determined" 2;
- D9's symptom list.

**Evidence.** `playwright-core/lib/coreBundle.js:38768-38777`: Chromium's `goBack` is `Page.getNavigationHistory`, then `Page.navigateToHistoryEntry({ entryId: entries[currentIndex - 1].id })`. That jumps to an exact index and never runs the back-button logic that skips entries flagged as added without user activation. Script `history.back()` (the Task 5 fallback, and the guard's own calls) is also exempt, because the intervention applies only to the browser's Back UI.

**Impact.**
- The Escape case will pass on Chromium whether or not the intervention skips the form's entry.
- R1's riskiest engine-specific piece therefore has no automated coverage.
- The PR would state that three engines proved it.

**Smallest change:**
1. Correct the DC10 and D4 text: the Escape case proves Escape means Keep Editing and that a second Back asks. It does not prove anything about the intervention.
2. Add to Task 5 (or the gate) a one-time **manual** check in headed Chrome using the toolbar Back button, recorded in the PR:
   - a change made by keyboard only (arrow keys in Visibility), then toolbar Back → dialog;
   - Escape, then toolbar Back → dialog again.

   A skip seen here goes to the owner under D9, like any other R1 symptom.
3. Under the PR's Verification heading, say that the intervention was checked by hand.

Note on the risk itself: when Escape's re-push is skipped, the outcome equals the R1 fallback for that one path (Back leaves without asking). It is never worse than not pushing.

### M3. Two required mutations cannot fail, and one of them hides the ordering bug that §11 item 5 exists to prevent.

1. **Task 1, mutation "Remove `initialFocus={keepEditingRef}`".**
   - With no `initialFocus`, `DialogPopup.js:75` uses `createDefaultInitialFocus`.
   - That returns `true` except on touch (`utils/popups/popupStoreUtils.js:45-47`), so the first tabbable element is focused (`FloatingFocusManager.js:380-392`). That element is Keep Editing, which is first in the DOM.
   - The test still passes and the checkpoint stalls.
   - **Fix:** drop this mutation, and keep `initialFocus` for touch opens (a note in D3). The "swap order" mutation already pins DOM order.
2. **Task 3, mutation "call `resolve()` before `history.back()`".**
   - The order test records `back` when it is *called*, and `back()` is still called synchronously before the `await` continuation runs `push`. Both named tests pass.
   - The real defect, `router.push` running before the traversal completes, goes uncaught.
   - **Fix:** in Task 3's "Discard after a link with an entry pushed …" and in Task 4's "a saved game releases the entry …", also record `popstate` in `order` (`window.addEventListener("popstate", () => order.push("popstate"))`) and expect `["back", "popstate", "push"]`.

Smaller mismatches, listed under Minor m9:
- Task 3 mutation 1 names the synthetic-Forward test, which still passes (the event carries `__pgGuard` itself). The other named test does fail.
- Task 4 mutation 1 says "arms after a choice changes …" fails. The two `new Date()` calls usually land in the same millisecond, so only "keeps the start date …" reliably fails.
- Task 5 mutation 1 gives the reason "bounce: `backs` > 1". The remounted form has `guardHrefRef = null`, so there is no bounce. The test fails on the `__pgGuard` assertion and on the final Back instead.

### M4. "Leave site?" on sign-out is claimed as coverage, but Stay cannot keep the user's entries.

**Where:** Goal bullet 4 ("on sign-out"); the PR description's Behaviour changes; design §11 item 3 ("Sign-out is a full-page navigation and is covered by `beforeunload`").

**Evidence.**
- `user-avatar-menu.tsx:42-45` awaits the server action `getKeycloakLogoutUrl()`, which calls `auth.api.signOut` (`components/auth/actions.ts:39`). That deletes the session cookies (`nextCookies()`).
- Cookie writes make Next re-render the current page in the action response (`request-cookies.js:112-115`, `action-handler.js:826`). `/game`'s page then has no session and calls `redirect("/")` (`game/page.tsx:23-26`). That is a soft navigation the guard never sees.
- Only after that does `window.location.href = logoutUrl` raise `beforeunload`.

**Impact.**
- The new prompt appears, but **Stay** leaves the user already signed out, and the redirect unmounts the form anyway.
- This is a new, misleading prompt on today's form, and a promise the PR cannot keep.

**Smallest change (pick one):**
- In W2a-2b, wrap `handleSignOut` in `confirmNavigation(() => void handleSignOut())`, with one unit test. This is the same pattern as the search, and §11 item 3 already asks for it in shared chrome.
- Or remove "sign-out" from the Goal and the PR text, add a design-correction row, and list it under Found, not fixed.

### M5. The R1 stop rule has a loophole and counts infrastructure flakes as R1.

**Where:** D9 "What is not grounds for the fallback"; Task 5 Steps 3-4.

1. **"`goBack` times out while the page state is right" is judged by the implementer, mid-run.** The fix swaps the real traversal for script `history.back()` on Firefox and WebKit, and the decision is made after seeing a failure.
   - **Fix:** decide it up front.
   - Add Task 5 Step 0, a throwaway control probe that is not committed and runs under the lock. It loads a static page, runs `history.pushState({}, "", location.href)` then `page.goBack({ waitUntil: "commit" })`, on each engine.
   - Allow the substitution only on an engine where the control also times out, never on Chromium, and only with the controller's sign-off.
2. **`--repeat-each=5 --retries=0` runs 120 tests at 4 workers through `testProxy`**, which the config says drops connections under concurrency (`playwright.config.ts:9-14`). D9 counts "any failure or flake" as R1, so an `ECONNRESET` would escalate to the owner.
   - **Fix:** run the repeat with `--workers=2`.
   - Count a failure as R1 only when its assertion matches one of D9's listed symptoms.
   - Rerun infrastructure errors (`ECONNRESET`, `page.goto` timeouts, webServer) once with `--workers=1`, and record them.

### M6. The two-PR split needs more than "run the gate after Task 5".

The ruling (W2a-2a = Tasks 1-5, W2a-2b = Task 6) is sound: Tasks 1-5 do not depend on Task 6. The plan still needs these changes.

**W2a-2a:**
- **Goal:** move bullet 3 ("Back to Games" and the search) to 2b.
- **Review Focus:** move item 7 to 2b.
- **Gate (Task 7):**
  - the scope check uses 2a's file map (no `back-button`, `navbar-search` or `mobile-search-overlay` files, and no Task 6 tests);
  - drop the `router.push … confirmNavigation` grep;
  - expect **+8 per browser**, not +10.
- **PR description, Behaviour changes:** remove "Back to Games and the search" and "`BackButton` has an `href` form".
- **PR description, Known until W2a-2b:** add these three points, all verified in the code:
  - Enter in the navbar search, a recent search, and Enter in the mobile overlay leave without asking. Clicking a search *result* does ask, because results are anchors.
  - "Back to Games" leaves without asking when it pushes `/games`. When `document.referrer` is same-origin it asks, because `router.back()` is `history.back()` (`app-router-instance.js:240`) and lands on the form's own entry.
  - `registerNavigationGuard` and `confirmNavigation` ship with no caller in 2a.
- **Owner questions:** drop the D10 split offer (it is ruled). Rewrite D10 as a ruling.

**W2a-2b:**
- **Starting point:**
  - its own branch, cut from `main` after 2a is merged and pulled (nothing is deployed);
  - its own base file (for example `.superpowers/sdd/w2a/base-w2a2b.txt`) and log folder;
  - a Task 6 Step 0 with the same preconditions as Task 1's.
- **Hand-off:** the Task 6 dispatch must include the Global Constraints, D1 and D8, and must state that `create-form-guard.spec.ts` already exists on `main`.
- **Its own gate:**
  - static checks, Vitest and build;
  - the spec on three engines (30);
  - `game-new`, `search` and `game-detail` on chromium;
  - one bare three-browser run (**+2 per browser**);
  - the `router.push` grep;
  - a file-map check limited to Task 6's files (plus `user-avatar-menu.tsx` if M4 is fixed there).
- **PR description:** both PRs list the design departure "§21's single W2a-2 is shipped as 2a and 2b".

---

## Minor

- **m1. A traversal while the dialog is open (D4 state table).**
  - *Back, then Forward with the dialog open:* the marked-landing branch only updates `guardHrefRef`, so the "back" dialog stays open. A later Discard then pops to the form's own entry and strands the user.
  - **Fix:** on a marked landing while `pending?.kind === "back"`, call `setPending(null)` (Forward means keep editing; the mark is already on top).
  - *Back while a link or navigate dialog is open:* `ask` overwrites `returnFocusRef` with the focused Keep Editing button, which is about to unmount.
  - **Fix:** in `ask`, keep the earlier `returnFocusRef` when `pending !== null`.
- **m2. The scroll jump on Back is cheap to remove now ("Could not be determined" 3).**
  - A same-document Back to the form's own entry restores the scroll saved when the entry was pushed (the first input). After Keep Editing, Base UI returns focus with `preventScroll: true` (`FloatingFocusManager.js:498-500`), so the user can be left far from the field they were on. On the long log form this matters.
  - **Fix:** in `pushGuardEntry`, set `history.scrollRestoration = "manual"` before and after the push. The setting is per entry, so other entries keep `auto`. This is two lines.
- **m3. Make `release` idempotent.** A second call while a pop is in flight still sees the mark and calls `history.back()` again, overshooting the page before the form. This can happen with a double submit before `isPending` renders.
  - **Fix:** keep the in-flight promise in a ref and return it.
- **m4. A failed save is untested.** Add to Task 4: `createGame` resolves `{ success: false }` → `isArmed()` is true, `__pgGuard` is still on top, `push` is not called, and `history.back` is not called.
- **m5. Task 3's RED list includes two tests that pass before Task 3.** "release resolves at once without going back when no entry was pushed" and "after release, input pushes nothing" both pass on Task 2's code. Mark both as guards, per the plan's own TDD rule.
- **m6. Use `expect.poll` for the focus check in spec test 1.** Focus returns in a microtask after the exit animation unmounts the popup. Use `await expect.poll(() => page.evaluate(() => document.activeElement !== document.body)).toBe(true)` instead of a one-shot `evaluate`.
- **m7. Two inherent limits to document in the PR, not fix.**
  - Two fast Back presses (or a long-press history jump) pass the dialog, because the second traversal is not blocked.
  - A form opened in a new tab has nothing behind it, so Discard after Back stays on the form with focus on `<body>` ("Could not be determined" 4).
- **m8. An outline may appear on the `tabIndex={-1}` H1** when Keep Editing falls back to it after a keyboard Escape (`:focus-visible`). Consider `focus-visible:outline-none` on that H1 only; it is a programmatic target, not a control. This is cosmetic, and it is an owner and design call.
- **m9. Correct the mutation texts noted in M3** (Task 3 mutation 1, Task 4 mutation 1, Task 5 mutation 1).
- **m10. Fix D4's "Task 2's subset" note.** The subset's `keepEditing` is `setPending(null)`, while D3 says `onKeepEditing` is called on Escape too. That is fine, but the note should also exclude `leavingRef`'s use in the `"back"` branch, which is absent in Task 2. As written, a literal implementer could keep a dangling `"back"` reference.
- **m11. Create the lock's directory first.** A reboot wipes the scratchpad, and then `flock` fails with "No such file or directory". Add `mkdir -p /tmp/claude-1000/s/469229652006/scratchpad` before the first `flock`. The memory note `reference_one_backend_test_run_at_a_time` says the scratchpad is wiped on a WSL crash.
- **m12. A guarded link still runs the link's own `onClick`.** `NavbarSearch.addSearchAndClose` (`navbar-search.tsx:50-55`, `:152`, `:158`) records a recent search even when the user then chooses Keep Editing. This follows from F8 (capture `preventDefault` keeps the Link from navigating but not its `onClick`). It is acceptable; note it in the 2a PR.

---

## State and event table

Key: ✓ = the plan specifies it and it is correct. **GAP** = unspecified or wrong (finding in brackets).

States:
- **C0** = clean, no guard entry;
- **C1** = clean, guard entry on top;
- **A1** = armed, guard entry on top;
- **A0** = armed, on the form's own entry with the "back" dialog open;
- **DL / DN** = dialog open from a link / from `confirmNavigation`;
- **R** = released;
- **Mf** = mounted on a marked entry by Forward in the same document;
- **Mr** = mounted on a marked entry after a reload.

| State | Event | Plan | Verdict |
|---|---|---|---|
| C0 | first input, change or click in the form (portals included) | push one marked entry | ✓. Keyboard radio changes dispatch a hidden-input click (`RadioRoot.js:151-156`), so they also push. |
| C0 | link, `confirmNavigation`, `beforeunload` | proceed | ✓ |
| C0 | Back | ordinary traversal; `backs` 0 | ✓ |
| C1 | more input | nothing | ✓ unless the mark was stripped, then a second push (**GAP**, B1) |
| C1 | Back | pass-through, one press | ✓ |
| C1 | link | not intercepted; marked entry stays below the new page | ✓ (Back returns to the form, then passes through) |
| C1 or A1 | navbar or FAB "Create Game" (same URL) | not intercepted | **GAP**: the mark is stripped (B1) |
| C1 or A1 | skip link `#main-content` | not intercepted | **GAP**: a same-path null-state entry; Discard after Back stays (B1) |
| C1 or A1 | a server action that writes a cookie (token refresh, about every token lifetime) | not considered | **GAP**: the mark is stripped (B1) |
| C1 or A1 | reload | a prompt if armed; the mark survives (`create-initial-router-state.js:35`) | → Mr |
| A1 | value returns to the defaults | disarm → C1 | ✓ (D7 table; switches and the calendar day never return, as stated) |
| A1 | in-app link | `preventDefault` → DL | ✓ |
| A1 | Back | → A0, dialog | ✓ |
| A1 | Back twice quickly | — | **GAP** (inherent; document it, m7) |
| A1 | `beforeunload` (reload, close, typed address) | `preventDefault` | ✓ |
| A1 | sign-out | "Leave site?" claimed | **GAP**: Stay cannot keep the entries (M4) |
| A1 | Save succeeds | `release` → pop → push | ✓ ordering not pinned by a test (M3); a double submit gives two backs (m3) |
| A1 | Save fails | stays armed | ✓ by code; untested (m4) |
| A0 | Keep Editing (click) | re-push with user activation | ✓ |
| A0 | Escape | re-push without activation | ✓ semantics; the Chromium skip is unobservable (M2) |
| A0 | Discard | released; `history.back()` once | ✓ only if the entry below is a different path (B1); no entry below means it stays (m7) |
| A0 | Forward | `guardHrefRef` updated; the dialog stays | **GAP** (m1) |
| A0 | Back again | leaves; the form unmounts | inherent (m7) |
| DL or DN | Keep Editing or Escape | close; the push is a no-op | ✓ |
| DL | Discard | `release` → `router.push(path)` without the locale | ✓ (DC2 verified) |
| DN | Discard | `release` → `go()` | ✓ |
| DL or DN | Back | `ask` replaces the kind with "back" | **GAP**: the return-focus target is overwritten (m1) |
| R | the `popstate` from `release` | ignored | ✓ |
| R | input | nothing | ✓ |
| Mf | Back | asks if armed, passes through if clean | ✓ |
| Mr | Back, Discard or Save | treated as Mf | **GAP**: cross-document (M1) |
| any | the form unmounts while the dialog is open | listeners and dialog go with it | ✓ (unspecified but harmless) |
| any | Strict Mode double effects | idempotent effects; registry unregister checks identity | ✓ |
| any | Fast Refresh | refs survive; a remount re-reads the mark | ✓ (dev only) |
| any | locale switch | — | n/a (`locales: ["en"]`) |
| any | session expiry | no redirect in the app; the save fails and stays armed | ✓ |

---

## Design corrections DC1-DC10

| DC | View |
|---|---|
| DC1 | Agree. |
| DC2 | Agree, verified (`next-intl` `applyPathnamePrefix` in `navigation/shared/utils.js:140-158`). Keep the same-page exclusion, but it feeds B1, so B1's fix is required. |
| DC3 | Agree, verified (`app-router.js:240-251` and `:272-286`; `restore-reducer.js:22-31`): `__NA` with no tree restores the current tree, and a state without `__NA` reloads. |
| DC4 | Agree. |
| DC5 | Right within one document. Wrong for a reload (M1). |
| DC6 | Agree, and the H1 does get focus: `getFirstTabbableElement` falls back to the container (`FloatingFocusManager.js:79-87`). The Discard paths that do not navigate leave focus on `<body>` (B1, m7). |
| DC7 | Agree; it keeps working after W2a-18 removes the nested `<main>` (the navbar sits outside `main#main-content`, `layout.tsx:77-80`). |
| DC8 | Agree; it covers every field on today's form (F5 checked against `form-field.tsx:79-86`, `:232-237`, `:280-284`, `:362-380` and `location-autocomplete.tsx:96-117`). |
| DC9 | Agree. |
| DC10 | The two cases are right. The Escape case's stated purpose is not achievable (M2). |

## "Could not be determined" list

| # | Must it be settled before building? | How |
|---|---|---|
| 1 | Yes, before Task 5 | The control probe in M5. |
| 2 | Before the PR is marked ready, not before building | Manual headed-Chrome check (M2). |
| 3 | No | Fix cheaply now (m2). |
| 4 | No | Document it (m7). |
| 5 | Yes | This is not found-not-fixed; it is B1 and is fixed there. |
| 6 | — | The `popstate` race is benign. The real `HistoryUpdater` problem is the strip in B1. |

## The R1 stop rule

The intent is right: build the primary design, observe on three engines, and escalate without switching the constant. It needs:
- M5's objective harness criterion and the infrastructure-flake handling;
- M2's admission that the Chromium intervention is out of reach of automation;
- B1's cases added to the history-case list once they exist. A failure there is a bug in this PR, not R1.

---

## Checked and found sound

- **F2 and Adv N1 (TanStack):** `useForm.js:57-60` calls `update` with no dependency list; `FormApi.js:93-121` writes new defaults only when they differ and the form is untouched; `utils.js:189-224` compares Dates by time. Defaults kept in `useState` are the same object, so `update` returns early. The values the form submits do not change.
- **F6 and F7 (Next):** verified (`app-router.js:37-66`, `:82-95`, `:240-294`). F7's consequence is what B1 turns on.
- **F8:** `link.js:308-320` returns when `e.defaultPrevented`, after calling the user's `onClick`.
- **F10:** Base UI's `finalFocus` function semantics (`DialogPopup.d.ts:24-34`, `FloatingFocusManager.js:458-503`). `AlertDialogCancel` is a `Close`; Discard is a plain `Button`, so it never triggers `onOpenChange`.
- **The success-save ordering with the revalidating `createGame`** (`actions.ts:166`): the action promise resolves before the reducer's state commits (`server-action-reducer.js:212` and `:239-273`), so `release()` sees the mark and pops first.
- **Playwright waits:** `goBack` and `goForward` wait for a same-document navigation (`coreBundle.js:23750-23787`, `requiresNewDocument = false`).
- **Plan assumptions confirmed in the code:**
  - the Discard dialog is rendered outside `<form>` (F11);
  - `TypographyH1` is the only `tabIndex` consumer (only `/game` passes it, so no other heading becomes focusable);
  - the `game.discard` keys match §14 exactly (U+2019);
  - `min-h-11` overrides `h-9`;
  - the tab bar's `aria-label` is "Main navigation";
  - the mock search user is "Found User";
  - `extractOperationField` is exported.
- **Rules:** none broken in the plan's code (no comments, no barrel files, `fireEvent`, no new dependencies).

## Could not determine by reading

- Whether Chromium sets the skip flag after a non-activated push when the document had an earlier activation (sticky versus per-navigation). Also whether Firefox (`browser.navigation.requireUserInteraction`) or WebKit apply an equivalent, and whether Juggler's or WebKit's `goBack` honour it.
- Whether Better Auth's token refresh inside `getAccessToken` writes the account cookie on every refresh. CLAUDE.md implies it does; I did not trace `better-auth`'s source. B1 holds without it, through the same-URL link.
- Whether `vi.useFakeTimers()` fakes `window.setTimeout` in this Vitest jsdom environment (needed by Task 3's 1,000 ms test). The plan says a prototype passed.
- Whether Base UI's Combobox dispatches a native `change` on its hidden input when an option is picked. If it does, Task 4's "remove `onClickCapture`" mutation survives.
- The exact scroll position each engine restores on the same-document Back (m2).
- The Vitest total of 965 and the gate's base count of 142 per browser.

---

## Re-check after revision

A scoped re-check of the revised `plan-W2a-2.md`, which now ships as three PRs: W2a-2a-i (Tasks 1–4, gate 4G), W2a-2a-ii (Tasks 5–6, gate 7) and W2a-2b (Task 8, gate 9). I checked it against the installed `next` 16.1.6 and `@base-ui/react` and against the code. I only read code; I ran nothing. "Line N" means a line of the revised plan.

### Verdict

**Ready after changes.** Two changes are needed:
1. **R-M1:** in the hook (Task 4), set the form's own entry back to `auto` on mount and before the guard's own `history.back()` calls. Add two tests.
2. **R-M2:** in the text of Tasks 5, 6 and 8, say where a defect in the merged hook goes.

Tasks 1–3 can start now: neither change touches them.

| Severity | Count |
|---|---|
| Blocker | 0 |
| Major | 2 |
| Minor | 2 |

### Major

#### R-M1. The form's own entry can stay `manual`, and every page Next pushes from it then copies `manual`

**Where:**
- D4: lines 440-442 (`pushGuardEntry`), 454 (`done`), 476-480 (the mount effect), 515 (the clean pass-through) and 557 (Discard's `back` branch);
- DC13 (line 226: "leaves every other page as it was");
- the state table rows at lines 609, 621 and 627.

**Problem.** DC13 is right that a push copies the current entry's scroll mode (F25). That is why it rejected my m2, and the correction stands. But only `release`'s pop (line 454) sets the own entry back to `auto`. Three paths leave the user resting on the own entry while it is still `manual`. From there, Next's `router.push` copies `manual` into the next page and into every page pushed after it in that tab: DC13's own objection.

1. **Reload, then Back.** Spec case 11 (lines 1198-1202) walks this path.
   - The user changes the form, so the own entry is set to `manual`. Then they reload and press Back.
   - That Back is a cross-document traversal to the own entry. The entry keeps its mode, so in the new document `history.scrollRestoration` reads `manual`.
   - The next link click pushes a `manual` page. From then on, Back and Forward stop restoring scroll positions in that tab.
2. **A new tab with nothing behind the form.**
   - The clean pass-through's `history.back()` (line 515) and Discard's `history.back()` (line 557) do nothing.
   - The user stays on the `manual` own entry, and the next link copies it.
3. **Forward onto the own entry after a pass-through or a Discard.** The form mounts clean on that entry, and the next link copies `manual`.

Next's app router never sets `scrollRestoration`. In `next/dist`, only the pages router (`shared/lib/router/router.js`) and the config schema mention it, so nothing else resets it.

**Smallest change (Task 4, final D4):**
- **Mount effect:** make `window.history.scrollRestoration = "auto";` its first line, before the token check.
  - This is harmless on any entry the form mounts on.
  - The A0 dialog state is unaffected: a Back from the guard entry to the own entry does not remount the form, so DC13's reason (no scroll jump on that Back) still holds.
- **Line 515:** `else { window.history.scrollRestoration = "auto"; window.history.back(); }`.
- **Discard's `back` branch:** add `window.history.scrollRestoration = "auto";` before `window.history.back();` (line 557).
- **Tests**, in Task 4's "traversals …" describe, using the same recording accessor:
  - `it("mounting on an entry left manual sets it back to auto")`: seed `modes = ["manual"]` and render clean. `modes.at(-1)` is `"auto"`.
    - Mutation: delete the mount line.
  - `it.each` over two rows, `it("the guard's own Back leaves the own entry auto")`:
    - rows: armed (Back, then Discard) and clean (Back passes through);
    - setup: a call-through `history.back` spy pushes `"back"` into the same `modes` array;
    - assertion: the pair `"auto", "back"` is the last thing recorded before the landing.
    - Mutation: delete either line.
  - The existing test "marks only the form's own entry manual …" (line 991) changes its expectations to `["auto", "manual", "auto"]` after the input and `["auto", "manual", "auto", "auto"]` after release.
- **Text:**
  - DC13's last clause: "and puts the own entry back to `auto` whenever the form mounts on it or the guard itself leaves it".
  - The mount, clean-Back and Discard-after-Back rows of the state table gain "own entry set to `auto`".

#### R-M2. The plan still does not say where a defect in the merged hook goes, and Task 6 contradicts gate 7

**Where:**
- Task 6 Step 4, third bullet (line 1219): "A failure in cases 1, 3 or 7 is a bug in Tasks 2–5: report it with the log; the controller dispatches a fix and re-runs this task."
- Task 5 Step 4 has no rule for this.
- Task 8 Step 4 (line 1322) sends cases 1–12 "through D9 as in Task 6".

**Contradiction.** By W2a-2a-ii, Tasks 2–4 are merged on `main`. A fix dispatched "in this task" would change the hook, and these checks forbid that:
- W2a-2a-ii: Task 7 Step 5 (line 1238) and the File map (line 795) allow no change to the hook, the dialog, `navigation-guard`, `form-values` or `messages/en.json`;
- W2a-2b: Task 9 Step 5 (line 1341) has the same rule.

The File map's "reported, not slipped in" stops at the report and says nothing about what happens next.

**Smallest change.** Replace the third bullet of Task 6 Step 4 with the text below, and add the same text to Task 5 Step 4 and Task 8 Step 4:

> A failure in cases 1, 3 or 7, or a Task 5 test that fails because of the hook, stops the task: report it with the log.
> - If the fix is in `create-game-form.tsx`, `typography.tsx` or the create page, the controller dispatches it in this PR and re-runs the task.
> - If the fix is in the hook, the dialog, `navigation-guard`, `form-values` or `messages/en.json`, it goes in its own hook-fix PR. That PR is cut from `main` and has its own failing test, mutation and gate. It is merged and pulled first; then this branch is rebased and the task re-run. Such a fix never goes in W2a-2a-ii or W2a-2b.
> - A browser-history failure stays R1 (D9).

### Minor

- **R-m1. The known limits (lines 640 and 642) miss two outcomes of the Discard walk.** No code change; add a few words to each line.
  - **After a reload** (line 640): Discard from Back lands on the old document's empty form, not on the page before the form. The walk's first step is a cross-document traversal, and the walk ends with the document. One more Back leaves. Line 640 covers only the plain Back.
  - **In a new tab** (line 642):
    - The walk's `history.back()` brings no `popstate`, so `discardWalkRef` stays at 1.
    - A later Forward onto the guard entry is then taken as a walk step and sent back to the same form.
    - The form is already released, so no data is at stake.
- **R-m2. The prototype counts do not match the tasks.**
  - Gate 4G (line 1010) and the Self-review (lines 1419 and 1427) say "26 hook tests and 4 dialog tests".
  - Task 1 specifies 5 dialog tests (lines 840-842).
  - Tasks 2–4 declare 33 hook `it`s (10 + 13 + 10), which is 41 at run time once the 9 `it.each` rows are counted. So "measured, not guessed" covers Tasks 3 and 4, not all of Task 2 (line 1429 says Task 2's mutations were run against the first plan's prototype).
  - **Change:** in line 1010, say "every Task 1–4 test" without numbers. In line 1427, add "(Task 2's tests as in the first plan's prototype)".

### The original findings

| Finding | Status | Where in the revised plan |
|---|---|---|
| B1 | Addressed | D4 lines 434-446, 448-466, 488-516, 548-563; DC11; Task 4 lines 980-985 and 996-1000; spec cases 9 and 10 (lines 1189-1197) |
| M1 | Addressed. My "clear a foreign mark on mount" was dropped; I agree (below) | DC12; D4 lines 353, 477, 500, 530; Task 3 lines 947-948 and 960-961; Task 4 lines 989 and 1003; spec cases 11 and 12 (lines 1198-1206); known limit at line 640 |
| M2 | Addressed | F23; D4 line 634; D9 lines 727-731; Global Constraints line 103; the W2a-2a-ii PR outline (line 1244) |
| M3 | Addressed | Task 1 line 851; Task 3 lines 953 and 964; Task 5 lines 1076 and 1086 |
| M4 | Addressed | D8 line 706; DC15; Task 8 lines 1305-1311 and 1328 |
| M5 | Addressed | Task 6 Step 0 (lines 1100-1121); Global Constraints line 89; D9 lines 713-716; the repeat run at two workers (line 1214) |
| M6 | Addressed, then replaced by the three-PR split | header table (lines 9-11); D10; File map (lines 759-811); gates 4G, 7 and 9 |
| m1 | Addressed | D4 lines 419-422 and 486; Task 4 lines 987-988 and 1001-1002 |
| m2 | Addressed in a corrected form; I agree with the correction. R-M1 is what remains | DC13; D4 lines 440-442 and 454; Task 4 lines 991 and 1005; spec cases 2 and 8 |
| m3 | Addressed | D4 line 449; Task 4 lines 990 and 1004 |
| m4 | Addressed | Task 5 lines 1077 and 1087 |
| m5 | Addressed | Task 3 lines 951-952 |
| m6 | Addressed | spec case 1 (line 1150) |
| m7 | Addressed | known limits (lines 641-642); R-m1 adds two outcomes |
| m8 | Addressed as an owner question | D6 line 664; the PR outline (line 1262) |
| m9 | Addressed | Task 3 line 945; Task 5 line 1084; Task 6 line 1221 |
| m10 | Addressed | D4 lines 585-592 |
| m11 | Addressed | Global Constraints line 88 |
| m12 | Addressed | the PR outline (line 1258) |

### The three planner disputes

- **(a) m2 corrected: I agree.**
  - The HTML "URL and history update steps" give a pushed entry the current entry's scroll restoration mode. A fragment navigation does the same.
  - So my "manual before and after the push" would have made the guard entry `manual`, and every entry pushed from it.
  - The plan's order is correct for the paths that go through `pushGuardEntry` or `release`: `manual` on the own entry, push, `auto` on the guard entry, `auto` when `release`'s pop lands. Keep Editing's re-push after a Back goes through the same branch, so its new guard entry is `auto` too.
  - The paths that bypass both are R-M1.
- **(b) Dropping "clear a foreign mark on mount": I agree.**
  - Every reader of the mark compares it with `DOC_TOKEN`: lines 435, 477 and 500. A foreign token therefore already behaves as "no mark".
  - Clearing it changes no outcome: after a reload, the input still pushes, and Back onto the old entry still asks through `guardHrefRef`.
  - It would also stop Task 3's `popstate` presence-check mutation (line 961) from failing anything, as the planner says.
- **(c) `onClickCapture` must stay: I agree, and checked it.**
  - Nothing under `@base-ui/react/combobox` calls `dispatchEvent`, so picking an option fires no native `input` or `change`.
  - A keyboard pick calls `listItem.click()` (`combobox/input/ComboboxInput.js:383-399`, `combobox/list/ComboboxList.js:85-96`). That click reaches the form's `onClickCapture` through the React portal, so a keyboard-only sport choice pushes the entry as well.
  - So the create-form test at line 1074 does fail the mutation at line 1089.

### The new B1 design, attacked

- **Re-mark with `replaceState` (lines 435-445):** sound.
  - Next's patched `replaceState` passes `__NA` states straight through.
  - A strip that arrives after the re-mark is caught by the next input, and until then `onGuardEntryRef` carries the position.
  - `release` and Back still work with the mark stripped: Task 4 has guard tests for both (lines 982-983).
- **`release` popping by ref (line 451):** sound in every path I traced, with one exception.
  - The ref is set false on every `popstate` that leaves the guard entry's URL (line 506). Next never pushes a same-URL entry: `HistoryUpdater` replaces when the URL is unchanged.
  - The exception is a Next push of a same-path URL with a different hash. That only happens after the skip link, then an input, then the navbar's "Create Game" link. It costs dead Back presses, no data, so I do not raise it.
- **The Discard walk (lines 490-498 and 553-557):**
  - **Overshoot: none.**
    - Same-document entries with the form's path can only come from this form: Next turns a same-URL push into a replace, and a different path always sits between two visits.
    - The walk stops at the first other `pathname + search`, and a cross-document step ends it.
    - A Back pressed during the walk adds one more step, which is what the user asked for (known limit, line 641).
  - **Stopping short:**
    - across a reload boundary (R-m1);
    - in a new tab (R-m1);
    - after 10 same-path entries, which takes five skip-link-and-input cycles; acceptable;
    - at a same path with a different `?query`, which is correct, because that is another page.
  - **Hash-only entries** are walked through, correctly. `pathOf` drops the hash, and Next ignores their `null`-state `popstate`. The skip link is a plain `<a>` (`skip-nav-link.tsx:5-10`), so Next never sees the fragment navigation, as F22 says. Case 10's count of 3 `backs` checks out.
  - **Loops and fighting its own `popstate`:** none. The walk branch runs first and returns, each landing makes at most one `history.back()`, and `release`'s `done` is not involved.
  - **Next's per-step restores:** harmless, as far as I can trace it. Each step dispatches a restore, and a late `HistoryUpdater` `replaceState` for an earlier step can only write the same `/en/game` URL. The action queue is first in, first out, so the last commit writes the landing page.

### The three-way cut

- **W2a-2a-i stands alone.** Every Task 1–4 test renders its own harness in jsdom, and the File map (lines 761-779) holds only the eight new files and `messages/en.json`.
- **Gate 4G's scope checks are meaningful.**
  - The file list must equal the map, and nothing may sit under `tests/`.
  - The `use-unsaved-changes-guard|discard-changes-dialog` grep proves that no screen uses the hook. It matches only the hook, since the dialog does not import itself.
  - The `__pgGuard` grep proves that only the hook writes the mark.
- **W2a-2a-ii's file map** (lines 781-795) leaves the hook, the dialog and the messages untouched. The routing gap is R-M2.
- **The Playwright counts agree throughout:**
  - gate 4G: +0 (142 per browser);
  - gate 7: +12 (154 per browser);
  - gate 9: +3 (157 per browser);
  - spec runs: 36 = 12 × 3, the repeat run 180 = 12 × 3 × 5, and 45 = 15 × 3.

### Other checks: no further findings

- **RED lists:**
  - Task 3's RED list holds against the Task 2 subset. Each new test either times out waiting for a `popstate` or finds no push. The two guards pass.
  - Task 5's "keeps the start date" really is RED: the date trigger shows hours and minutes (`form-field.tsx:349-355`).
  - Task 8's Sign Out test is RED, because today `handleSignOut` calls `getKeycloakLogoutUrl` at once.
- **Mutations:** every one I traced fails its named test. That includes Task 4's "delete `onGuardEntryRef.current = false`", which re-marks the null-state hash entry instead of pushing, so `history.length` does not grow.
- **Rules:**
  - No `.claudedoc` link appears in any PR outline (lines 116, 1037, 1267 and 1356).
  - Every Playwright run uses `mkdir -p` and `flock` with `tee` (line 88, and lines 1016, 1115, 1213-1214, 1234 and 1337). `touch` is not needed, because `flock(1)` creates the lock file.
  - No comments: line 108 says so, and the scope greps at lines 1021 and 1239 check it.
  - Ternaries: line 101 requires them, and the plan's JSX has no `&&`.
  - Typography: line 99, and D6 routes the H1 through `TypographyH1`.

### Not verifiable without a browser

- Whether every engine keeps an entry's scroll mode across a cross-document traversal. R-M1's reload path relies on the HTML spec. The fix is harmless if an engine resets the mode.
- Whether WebKit fires `popstate` on a fragment navigation. Spec case 10 decides it.
- Whether a back/forward-cache restore can bring back a document with `discardWalkRef` above 0. The notification WebSocket and, in Firefox, the `beforeunload` listener probably make the page ineligible.
- Chromium's history-manipulation intervention, which only the owner's manual check can show.
- The order between Next's restore commits and the walk's traversals. I traced it as harmless (see above) but did not observe it.
- Whether the avatar menu's close and the alert dialog's open fight over focus in spec case 15. The case does not assert focus.
