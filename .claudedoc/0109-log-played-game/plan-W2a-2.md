# 0109 Web client W2a-2: Unsaved-changes guard, in three pull requests (W2a-2a-i, W2a-2a-ii, W2a-2b) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Three pull requests**, merged in this order (a ruling, D10). Each branch after the first is cut from `main` only after the one before it is merged and `main` is pulled (nothing is deployed).

| PR | Tasks | Gate | Size | Branch | Base file | Logs |
|---|---|---|---|---|---|---|
| **W2a-2a-i** | 1–4 | Task 4G | ≈ 1,230 | `feat/0109-w2a2-unsaved-changes-guard` (exists, cut from `main` at `a935945`; the worktree is on it) | `.superpowers/sdd/w2a/base-w2a2.txt` (exists) | `.superpowers/sdd/w2a/w2a2/` |
| **W2a-2a-ii** | 5–6 | Task 7 | ≈ 635 | `feat/0109-w2a2a-guard-on-create-form`, cut from `main` after W2a-2a-i is merged and pulled | `.superpowers/sdd/w2a/base-w2a2a-ii.txt` (written in Task 5 Step 0) | `.superpowers/sdd/w2a/w2a2a-ii/` |
| **W2a-2b** | 8 | Task 9 | ≈ 390 | `feat/0109-w2a2b-guard-back-button-and-search`, cut from `main` after W2a-2a-ii is merged and pulled | `.superpowers/sdd/w2a/base-w2a2b.txt` (written in Task 8 Step 0) | `.superpowers/sdd/w2a/w2a2b/` |

### W2a-2a-i

**Goal:** Build the unsaved-changes guard's building blocks and the `useUnsavedChangesGuard` hook, proven in jsdom only. **No screen uses the hook yet, and nothing changes for a user.** It lands first so that the hook's behaviour (24 rows in D4, plus Next's rewrite, the reload token and scroll modes) is reviewed on its own, before any page depends on it.

After W2a-2a-i, `main` has `navigation-guard`, `form-values`, `DiscardChangesDialog`, the `game.discard` messages and the hook, each with its tests. No page imports the hook or the dialog; `confirmNavigation` has no caller.

### W2a-2a-ii

**Goal:** Wire the guard into today's create-game form (`/game`) and prove it on three browser engines, before the log flow depends on it.

After W2a-2a-ii a user who has changed anything on the create-game form:
- is asked "Discard this game?" before an in-app link takes them away (navbar, tab bar, notifications, search results, any `/en/…` anchor). **Keep Editing** stays with every entry intact. **Discard** goes where the link pointed;
- is asked the same before the browser's Back leaves. After Keep Editing or Escape, the next Back asks again. Discard lands on the page before the form in one step, also after the skip link or the navbar's own "Create Game" link was used on the form;
- gets the browser's own "Leave site?" prompt on reload, on closing the tab and on a typed address;
- who saved the game lands on it, also after a reload of the form. Back from the saved game shows an empty create form, never the submitted one;
- who changed a choice and changed it back, or only clicked inside the form, leaves with no dialog and with one Back press, and Forward never bounces.

**Known until W2a-2b** (stated in W2a-2a-ii's PR; verified in the code):
- **Sign Out** leaves a changed form without asking, as today.
- **"Back to Games"** leaves without asking when it pushes `/games` (no same-site referrer). With a same-site referrer it does ask, because `router.back()` is `history.back()` (`next/dist/client/components/app-router-instance.js:240`) and lands on the form's own entry.
- **The navbar search** leaves without asking on Enter and on a recent search; so does **the mobile search overlay** on Enter. Clicking a search result or "View all results" does ask (they are anchors).
- `registerNavigationGuard` and `confirmNavigation` ship with no caller.

### W2a-2b

**Goal:** On a changed create form, "Back to Games", the navbar search (Enter, a highlighted result, a recent search), the mobile search overlay (Enter) and **Sign Out** ask "Discard this game?" first. Keep Editing keeps the user on the form, signed in. `BackButton` gains an `href` form for W2a-14.

### Not in any of the three

Each belongs to a later W2a pull request; do not drift into them:
- the create-page choice (`/game` becoming "Plan a Game" / "Log a Played Game"), `/game/plan`, `/game/log`, the log form and its `resetDefaults` (W2a-10, W2a-14). No page passes `BackButton` an `href` yet; W2a-14 is the first;
- drafts, the restore offer and the Sign In that disarms the guard (W2a-16). With no drafts, the R1 fallback would lose entries on Back (see D9);
- `router.replace` after save. Today's create form keeps `router.push` (`replace` is the log form's, §11 item 5 and W2a-14);
- the viewer's time zone cookie, `TimeZoneSync`, `data-tz-sensitive`, and `sm:shrink-0` on the hero's "Played" span with its 640px test (all W2a-3);
- the share links, Copy Link, guests, removal and Add Score (W2a-4 to W2a-8, W2a-15).

**Architecture:**
- `src/lib/navigation-guard.ts` holds at most one active guard. `confirmNavigation(go)` from shared chrome (`BackButton`, navbar search, mobile search, Sign Out; wired in W2a-2b) calls `go()` at once unless an armed form has registered itself; then the form asks first.
- `src/hooks/use-unsaved-changes-guard.tsx` is the guard. It is armed while `dirty` is true and it has not been released. While armed it:
  - cancels `beforeunload`;
  - intercepts in-app anchor clicks in the capture phase;
  - registers with `navigation-guard`.

  On the first user input inside the form it pushes one history entry with the same URL, marked with this document's token (`__pgGuard: DOC_TOKEN`), so browser Back first lands on the form's own entry, where the hook either asks (armed) or passes straight through (clean). Because Next rewrites the current entry's state on every same-URL navigation and revalidating server action (F20), the hook tracks "the guard's entry is current" in a ref, not only in the mark. It re-marks a rewritten entry in place, and after a Discard from Back it keeps going back while the landing entry has the form's path (D4). It returns `{ dialog, release, confirmNavigation, onUserInput }`.
- `src/components/game/discard-changes-dialog.tsx` is the Base UI alert dialog, with Keep Editing first and focused.
- `src/lib/form-values.ts` compares form values by value (null ≡ undefined, Dates by time), so `dirty` returns to false when a change is undone.
- `CreateGameForm` keeps its defaults in state (created once), derives `dirty` with `useStore`, wires the guard and `release`s before it navigates after a save.

**Tech stack:** Next.js 16.1.6 (App Router), React 19.2.3, TypeScript strict, next-intl 4.8.2, TanStack Form 1.28.0, Base UI 1.6.0, Vitest 4.0.18 + Testing Library (jsdom 28, `fireEvent`), Playwright 1.64.1 with Next `testProxy` + MSW.

**Spec:**
- `.claudedoc/0109-log-played-game/design.md` (this folder): §0, §2 (the back control), §3 (file list), §7.10 (Discard row), §8.6 (dialog rules), §11 (all of it), §14 (`game.discard`), §16 (`create-form-guard.spec.ts`, `navigation-guard.test.ts`, the hook test), §20 R1, §21 row W2a-2, §22 opening paragraph and point 1 of the risk list, §25 Adv M2, M3, M4, N1, N7, GL M2, GL S8, GL S9.
- `requirements.md` (same folder): E2, L6, X7, and the §16 copy "Discard this game?" / "What you’ve entered will be lost." / "Keep Editing" / "Discard".
- `design-adversarial-review.md` N7 (Forward bounce).
- `plan-W2a-2-review.md` (this folder): the review this revision answers; see "Changes after review" at the end.
- Every file and line reference below was read on branch `feat/0109-w2a2-unsaved-changes-guard` at `a935945` (`main` with W2a-1, #129). Locate code by name; line numbers are hints.

## Global Constraints

- **Worktree and branch.**
  - Worktree: `/home/kevinlee/workspace/playground/playground-web-client-w2a`. Branch, base file and log folder per pull request: the table at the top. Tasks 1–4 and gate 4G are W2a-2a-i; Tasks 5–7 are W2a-2a-ii; Tasks 8–9 are W2a-2b.
  - Every command starts with `cd /home/kevinlee/workspace/playground/playground-web-client-w2a &&`. A subagent's shell starts in another directory and resets between calls.
  - Logs go to the pull request's log folder under `/home/kevinlee/workspace/playground/playground-web-client-w2a/.superpowers/sdd/w2a/` (git-ignored by `.superpowers/sdd/.gitignore`; W2a-1's logs already use the `t<N>-…` names one level up). Name them `t<N>-red.log`, `t<N>-green.log`, `t<N>-vitest-all.log`, `t<N>-pw.log`.
  - Diff base: W2a-2a-i uses `.superpowers/sdd/w2a/base-w2a2.txt` (exists; it holds `a93594505c40c0247162eb5b77c80fe78d036e8d`); W2a-2a-ii uses `base-w2a2a-ii.txt` (Task 5 Step 0); W2a-2b uses `base-w2a2b.txt` (Task 8 Step 0).
- **Skills.** Before writing code, load `/vercel-react-best-practices` (every task) and `/web-design-guidelines` (Tasks 1, 5, 6, 8). The guideline rules this PR must meet (§8.6 dialog rules, X7 focus, GL S8, GL S9) are already written into the Decisions below, so a failed guideline fetch does not block a task.
- **TDD.**
  - Each task writes its failing tests first and records the RED run in its log.
  - A test that passes before the change is a **guard**. It is marked "guard" below and its passing run is recorded.
  - A test that fails to import or compile before its task (a new module, a new export) is RED, not a guard.
  - Every non-guard test names the break it catches ("catches: …" below).
- **Required mutations.** Each task lists them. The reviewer applies each one by hand with the Edit tool, runs the named test, sees it fail, and undoes it with the Edit tool. Mutations are never committed.
- **Commands.**
  - Vitest on named files: `CI=1 npm test -- run <files> 2>&1 | tee <log>`. Quote paths with brackets.
  - **Every dispatch that changes code also runs the whole Vitest suite once at the end:** `CI=1 npm test -- run 2>&1 | tee …/t<N>-vitest-all.log`. On this base it is 965 passing. The count only grows; any failure outside the task's files is reported, never skipped.
  - Type check: `npx tsc --noEmit` (it covers `__tests__/` and `tests/`). Lint: `npm run lint`. Neither needs a lock.
  - **Every Playwright run** is `mkdir -p /tmp/claude-1000/s/469229652006/scratchpad && flock /tmp/claude-1000/s/469229652006/scratchpad/gradle-test.lock npx playwright test <project flags> --reporter=list <spec files> 2>&1 | tee <log>`. The `mkdir` is there because a WSL restart wipes the scratchpad and `flock` then fails with "No such file or directory". Never run Playwright outside the lock. If the controller names a different lock file in a dispatch, use that one.
  - **Infrastructure failures in Playwright.** A failed test whose error text contains any of `ECONNRESET`, `socket hang up`, `ECONNREFUSED`, `net::ERR_CONNECTION_REFUSED`, `NS_ERROR_CONNECTION_REFUSED`, `Could not connect to the server`, `page.goto: Timeout`, or a `webServer` start-up error is an infrastructure failure (the `testProxy` drops connections under concurrency, `playwright.config.ts:9-14`). Re-run exactly those tests once, under the lock, with `--workers=1 --retries=0`, and record both runs. A test that fails again, or any failure without that signature, is a real failure.
  - `--reporter=list` is required: the config's `html` reporter opens a report server on failure and blocks the shell.
  - Before a Playwright run, check port 3000 with `ss -ltnp 'sport = :3000'`. Playwright reuses a running server (`reuseExistingServer` is true locally). If one is listening, `readlink /proc/<pid>/cwd` must be this worktree; otherwise stop and report.
  - **If page loads hang** (`page.goto` or first-paint timeouts in specs this PR did not touch), the `.next` folder is moved aside, never deleted: `mv .next /tmp/claude-1000/s/469229652006/scratchpad/next-stale-$(date +%s)` (same filesystem, so it is instant), then run again once. Record it in the log.
  - Read results from the log file. Never re-run a test only to grep for another part of its output.
  - Playwright `retries` is 1 locally, so a flaky test shows as "flaky", not "failed". Read the summary line for "flaky" every time; a flaky browser-history case in `create-form-guard.spec.ts` (other than an infrastructure failure) counts as a failure under D9.
  - During tasks, Playwright runs only the affected specs (Tasks 1–4 run none). Tasks 6 and 8 run `create-form-guard.spec.ts` on all three projects (no `--project` flag), because three engines are the point of this work. The bare three-browser run of every spec happens once per pull request, in its ready gate (Tasks 4G, 7 and 9). A chromium run is never called "the full suite".
- **Vitest hygiene for history tests.** Every test file that spies on `window.history` has `afterEach(() => vi.restoreAllMocks())`. In the planning prototype, a failed test that never reached its `mockRestore()` left its spy in place, and every later test's call count was inflated. Every test awaits each traversal it starts (`nextPopstate()`), so no traversal lands in the next test.
- **Project rules (`CLAUDE.md`) that bind this PR.**
  - No barrel files; import from the defining file.
  - All visible text goes through next-intl, and every string lives in `messages/en.json`. Dialog text uses the `AlertDialogTitle` / `AlertDialogDescription` primitives, as `delete-game-dialog.tsx` does; other text uses the Typography components.
  - `cn()` for conditional classes. `Link` and `useRouter` come from `@/i18n/navigation`, never from `next/link` or `next/navigation`.
  - Ternaries, not `&&`, for conditional rendering in new code.
  - No new dependencies and no new test packages; use `fireEvent`, not user-event.
  - Engine traps: Firefox ignores synthesized `mouse.wheel` for React `onWheel` (this PR scrolls nothing); WebKit gives a broken `<img>` a 0×0 box (assert names as text, never avatar visibility; locate the avatar menu by `[data-slot="avatar"]`). Chromium's history-manipulation intervention lets the toolbar Back button skip an entry pushed without user activation; **Playwright cannot observe it** (F23), so no automated test claims to prove it (D9, manual check).
- **Lint traps found while planning** (all three were seen in a probe against this repo's ESLint):
  - `react-hooks/refs` forbids reading `ref.current` during render, including in dependency lists and in `useRef(stateValue)`. Read refs only in handlers and effects.
  - `@next/next/no-html-link-for-pages` rejects a literal `<a href="/en/…">` in test JSX. Put the href in a constant and write `href={gamesHref}`.
  - `react-hooks/globals` rejects a component that reassigns a variable declared outside it. Expose hook calls through buttons in a harness, or use `renderHook`; do not capture the hook's return in an outer `let`.
- **Comments.** None, in code or tests. `.claude/agents/comment-sicko.md` keeps only legal headers, vendor-forced gotchas, lint pragmas for faulty rules, public-API JSDoc and external issue links. Nothing in this PR qualifies.
- **Editing.** Source edits use the Edit and Write tools only (no `sed -i`, heredocs or shell redirection into source files; redirection into the log folder is fine). Never `git stash`, `git checkout -- <path>` or `git restore` over work.
- **Git.**
  - Stage explicit paths. Never stage `.claudedoc/` or `.superpowers/`.
  - One commit per task, after the checkpoint passes: `git add <paths> && git commit -m "<subject>" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"`.
  - A denied `git add` or `git commit` is reported, never worked around.
- **Checkpoint after each task (run by the controller).** After the task's GREEN run: code simplifier, then the comment-sicko pass, then a code reviewer (who applies the required mutations), then fix rounds, then the commit. All on Opus. Implementers dispatch no subagents.
- **Defects found by a later pull request (re-check R-M2).** When a test in W2a-2a-ii or W2a-2b (Vitest, or a spec case) exposes a defect:
  - The task stops and reports to the controller, with the log.
  - **A fix in the pull request's own files stays in that pull request.** For W2a-2a-ii that is `create-game-form.tsx`, `typography.tsx`, the create page and its own tests; for W2a-2b, its four components and its own tests. The controller dispatches the fix and re-runs the task.
  - **A fix in the hook, the dialog, `navigation-guard`, `form-values` or `messages/en.json` never goes in W2a-2a-ii or W2a-2b.** It goes in its own small hook-fix pull request, cut from `main` (branch `fix/0109-w2a2-guard-<topic>`), with its own failing test, required mutation, checkpoint (simplifier, comment-sicko, reviewer) and a gate like 4G.
  - After the owner merges the hook fix and `main` is pulled, `main` is **merged** into the feature branch (`git fetch origin && git merge origin/main`). A branch that has been pushed is never rebased. A branch that was never pushed may instead be recut from `main` and its commits re-applied. Then the stopped task is re-run from its RED step.
  - **A browser-history failure or flake (D9's cases) stays R1:** stop and report to the owner. The fallback is not built, and no hook fix is attempted for it, without the owner's approval.
- **What an implementer is handed.** The controller pastes into each dispatch: this Global Constraints section, the Decisions the task names (in full), the File map, and the task itself.
- **PR description.** Never links `.claudedoc` files. Ends with `🤖 Generated with [Claude Code](https://claude.com/claude-code)`. Nothing is deployed ("deployed" means merged to `main` and pulled locally).

## Review Focus

Concrete cases a reviewer must see working, each with its proof. Items i-1 to i-8 are W2a-2a-i's (jsdom only); items 1–10 are W2a-2a-ii's (user-visible; the hook-level tests they cite are already on `main` from W2a-2a-i, and are listed so the reviewer can trace them); items 11–12 are W2a-2b's. Spec case numbers refer to Task 6's list (1–12) and Task 8's (13–15).

**W2a-2a-i** (no screen uses the hook; every proof is a Vitest test in Tasks 1–4)

- **i-1. The building blocks.** `confirmNavigation` calls `go` at once with no guard and hands it to a registered guard otherwise; a stale unregister keeps the newer guard. `sameFormValues`: null ≡ undefined, Dates by time, `false` ≠ `undefined`. Tests: `navigation-guard.test.ts`, `form-values.test.ts` (Task 1).
- **i-2. The dialog meets §8.6 and X7.** `alertdialog` named "Discard this game?", described by "What you’ve entered will be lost.", Keep Editing first and focused, Discard destructive, both `min-h-11`, Escape keeps editing. Tests: `discard-changes-dialog.test.tsx` (Task 1).
- **i-3. Links, shared chrome and reload while armed.** An in-app anchor is prevented and asks; Discard releases and pushes the path without the locale; hash-only, same page, other origin, `_blank`, `download`, modified and non-left clicks pass; `confirmNavigation` asks; `beforeunload` is cancelled only while armed; release and unmount disarm. Focus returns to the opener on Keep Editing, else the H1, and stays put after Discard. Tests: Task 2.
- **i-4. Browser Back, core.** Nothing pushed on mount; one marked entry on the first input; Back while armed asks and Keep Editing re-pushes; Discard after Back reaches the page before; Back while clean passes through in one press; Forward after a remount does not bounce or cost a dead press. Tests: Task 3.
- **i-5. The document token (M1).** Another document's mark is not this form's entry: input pushes, and Back onto it asks. Tests: Task 3.
- **i-6. `release`.** Pops once, ignored by the dialog logic; resolves after 1,000 ms without a `popstate`; resolves at once when nothing was pushed; ordered `back`, `popstate`, `push`; idempotent; removes the reload prompt before React re-renders. Tests: Tasks 3 and 4.
- **i-7. Next's rewrite and the skip link (B1).** Re-mark without a second push; release and Back work on a stripped entry; Forward onto a stripped entry or the marked entry closes a Back dialog without bouncing; Discard walks past same-path entries. A Back while a link dialog is open keeps the first focus target. Tests: Task 4.
- **i-8. Scroll modes (m2, DC13, re-check R-M1).** Only the form's own entry is `manual`, and only while the guard entry sits above it: mounting on an entry resets it to `auto`, and so do the guard's own Back calls (clean pass-through, Discard after Back). Tests: Task 4.

**W2a-2a-ii**

1. **A changed form asks before a link, and both answers work.**
   - Expected: clicking the tab bar's "Games" opens "Discard this game?" with Keep Editing focused. Keep Editing closes it on `/en/game` with Private still checked. Discard lands on `/en/games`.
   - Tests: hook "asks before an in-app link …" and "Discard after a link releases, then pushes the path without the locale" (Task 2); spec case 1 (Task 6).
2. **Browser Back on a changed form asks, every time, and Discard takes one step.**
   - Expected: Back opens the dialog on `/en/game`. Keep Editing, then Back again, asks again. Discard reaches `/en/games`.
   - Tests: hook "Back while armed asks; Keep Editing pushes the marked entry again …", "Discard after Back goes back once more …" (Task 3); spec cases 2 and 6 (Task 6).
   - Not proven by any automated test: that Chromium's toolbar Back does not skip the entry (F23). That is the manual check at the top of the W2a-2a-ii PR (D9).
3. **Undoing a change, or only clicking, never costs an extra Back press (GL S9).**
   - Expected: change Visibility to Private and back to Public, then one Back reaches `/en/games` with no dialog. The start date does not drift on re-render (Adv N1).
   - Tests: `form-values.test.ts` (Task 1); hook "Back while clean passes through in one press" (Task 3); create form "arms after a choice changes and disarms when it changes back, across a re-render", "keeps the start date across re-renders" (Task 5); spec case 4 (Task 6).
4. **Forward never bounces (Adv N7), and a traversal closes a stale Back dialog (m1).**
   - Expected: click an unchanged radio, Back (passes through to `/en/games`), Forward, Forward. The browser rests on `/en/game` with the marked entry on top, and no extra `history.back()` ran. One more Back then leaves in one press. With the Back dialog open, Forward closes it.
   - Tests: hook "a clean form that reaches its marked entry by Forward passes Back through in one press" (Task 3); "Forward onto the marked entry closes the Back dialog and does not bounce", "Forward onto a stripped entry closes the Back dialog and does not bounce" (Task 4); spec case 5 (Task 6).
5. **Save never leaves the guard's entry behind; a failed save keeps everything.**
   - Expected: save → `/en/game/game-1`. Back shows `/en/game` empty and unmarked. One more Back reaches `/en/games`. A failed save stays armed with the entry on top.
   - Tests: create form "a saved game releases the entry before it navigates" (order `createGame`, `back`, `popstate`, `push`) and "a failed save stays armed on the marked entry …" (Task 5); hook "a second release while the first is in flight …" (Task 4); spec case 8 (Task 6).
6. **Next rewriting the current entry does not break Back (B1, F20).**
   - Expected: on a changed form, click the navbar's "Create Game" link (same URL, so Next replaces the entry without the mark), change Visibility to Protected, Back → the dialog; Discard → `/en/games`. The same after the skip link: Discard walks past the form's own entries to `/en/games`.
   - Tests: hook `describe("Next rewrites the marked entry")` (Task 4); spec cases 9 and 10 (Task 6).
7. **Reload (M1, F21).**
   - Expected: reload on a changed form raises "Leave site?"; accepting gives an empty form. Reload, then Back: the first Back shows the old document's form entry (empty, no dialog); the next Back reaches `/en/games`. Reload, change, save: lands on `/en/game/game-1` with no prompt.
   - Tests: hook "a mark left by another document is not this form's entry …", "after a reload, Back onto the entry that carries the old document's mark still asks" (Task 3), "release takes the reload prompt away at once …" (Task 4); spec cases 11 and 12 (Task 6), both with a real `page.reload()`.
8. **Close is covered.**
   - Expected: `page.close({ runBeforeUnload: true })` raises a `beforeunload` dialog only on a changed form.
   - Tests: hook "arms while dirty …" (Task 2); spec case 7 (Task 6).
9. **The dialog meets §8.6 and X7.**
   - Expected: `alertdialog` named "Discard this game?", described by "What you’ve entered will be lost.", Keep Editing first and focused, Discard destructive, both `min-h-11`, Escape keeps editing. Focus returns to the opener on Keep Editing, else to the page's H1. After Discard, focus is not pulled back to the opener. A Back while a link dialog is open keeps the first opener.
   - Tests: `discard-changes-dialog.test.tsx` (Task 1); hook "Keep Editing returns focus to the opener; Discard leaves it alone", "… returns focus to the H1 when nothing had focus" (Task 2), "Back while a link dialog is open keeps the first return-focus target" (Task 4).
10. **Back does not jump the scroll position (m2, DC13).**
    - Expected: the form's own entry is `manual`, every other entry stays `auto`.
    - Tests: hook "marks only the form's own entry manual, and leaves auto behind on release" (Task 4); spec cases 2 and 8 read `history.scrollRestoration` (Task 6).

**W2a-2b**

11. **Shared chrome asks first (Adv M4).**
    - Expected: "Back to Games", the navbar search (Enter, a highlighted result, a recent search) and the mobile overlay's Enter on a changed form open the dialog; Discard goes on.
    - Tests: `back-button.test.tsx`, `navbar-search.test.tsx`, `mobile-search-overlay.test.tsx` (Task 8); spec cases 13 and 14 (Task 8).
12. **Sign Out asks first (M4, DC15).**
    - Expected: avatar menu → Sign Out on a changed form opens the dialog; Keep Editing keeps the user on `/en/game`, signed in, with Private checked; Discard signs out.
    - Tests: `user-avatar-menu.test.tsx` (Task 8); spec case 15 (Task 8).

---

## Findings (what the code does today)

All evidence is from `a935945` and the installed packages.

| # | Area | Today | Evidence |
|---|---|---|---|
| F1 | Create form defaults | `useForm({ defaultValues: { …, startDate: new Date(), … } })` inline. Every render builds a new default date. | `src/components/game/create-game-form.tsx:60-77` (`startDate` at `:64`) |
| F2 | TanStack re-applies defaults | `useForm` calls `formApi.update(opts)` in a layout effect after every render. `update` writes the props' defaults into the values when they differ by deep compare and the form is untouched. Its `evaluate` compares Dates by `getTime`. | `@tanstack/react-form/dist/esm/useForm.js:57-60`; `@tanstack/form-core/dist/esm/FormApi.js:93-121`; `form-core/dist/esm/utils.js:189-224` (Dates `:196-198`) |
| F3 | Save success | `toast.add(…)`, then `router.push(`/game/${result.gameId}`)`, then `onSuccess?.()`. | `create-game-form.tsx:202-205` |
| F4 | Form element | `<form onSubmit=… className="space-y-4">` is the component's root; the sport listener resets `format` to `undefined`. | `create-game-form.tsx:222-236` |
| F5 | Field values | The combobox sets `val?.value ?? null`, so clearing the sport gives `null` (default `undefined`). A calendar pick sets seconds to 0; the time input keeps the date's seconds and milliseconds. Switches render `checked={value ?? false}`. `LocationAutocomplete` `onClear` sets `undefined`. | `src/components/ui/form-field.tsx:234-237`, `:362-367`, `:375-380`, `:281-284`; `create-game-form.tsx:310-314` |
| F6 | Next history patch | The App Router patches `pushState`/`replaceState`: a state with `__NA` passes straight through; otherwise it copies `__NA` and the tree from the current state and dispatches a restore. Its `popstate` handler ignores a null state, **reloads the page** for a state without `__NA`, and otherwise restores with the state's tree (missing tree → the current one). | `next/dist/client/components/app-router.js:82-95`, `:240-266`, `:272-286`; `router-reducer/reducers/restore-reducer.js` (`historyState` absent → `state.tree`, `preserveCustomHistoryState: true`) |
| F7 | Same-URL navigation | `HistoryUpdater` pushes only when the canonical URL changes, else replaces; it spreads `history.state` only when `preserveCustomHistoryState`. A same-URL `router.push` therefore replaces the marked entry with an unmarked one. | `app-router.js:37-66` |
| F8 | `next/link` | Its `onClick` calls the user's `onClick`, then returns if `e.defaultPrevented`; modified clicks and `target` other than `_self` are left to the browser. A document capture listener runs before React's root listeners, so its `preventDefault` stops the navigation while a Link's own `onClick` (the search's `addSearchAndClose`) still runs. | `next/dist/client/app-dir/link.js:46-51`, `:308-320` |
| F9 | Locale prefix | Routing has `locales: ["en"]` and no `localePrefix`, so it is `always`. next-intl's `useRouter().push(href)` adds the prefix itself; pushing an anchor's `/en/games` would go to `/en/en/games`. | `src/i18n/routing.ts`; `next-intl/dist/…/createNavigation.js:29-66`, `utils.js:140-158` |
| F10 | Base UI dialog | `AlertDialogCancel` is `AlertDialogPrimitive.Close` (its click calls `onOpenChange(false)`), `AlertDialogAction` is a plain `Button`, and the footer is `flex-col-reverse` on phones. `initialFocus`/`finalFocus` accept a ref or a function; a function returning `false` moves no focus. Escape closes through `onOpenChange(false)`. The popup's role is `alertdialog`. | `src/components/ui/alert-dialog.tsx:41-61`, `:80-94`, `:144-171`; `@base-ui/react/dialog/popup/DialogPopup.d.ts:24-34`; `floating-ui-react/components/FloatingFocusManager.js:458-503` |
| F11 | React portals | Synthetic events bubble through the React tree, not the DOM. Clicks in the combobox list and the date popover reach the form's capture handlers. A dialog rendered inside `<form>` would also hand Discard's click to the form first (a prototype pushed an entry this way). | prototype (scratchpad) |
| F12 | `BackButton` | A `<button>`: `router.back()` when `document.referrer` starts with this origin, else `router.push("/games")`. Arrow icon without an explicit `aria-hidden` (lucide adds `aria-hidden="true"` itself when no a11y prop is passed, `lucide-react/dist/esm/Icon.js:33`). Callers: `src/app/[locale]/game/page.tsx:31` and `src/app/[locale]/game/[id]/page.tsx:447`, both `label={t("game.detail.backToGames")}` without `href`. | `src/components/game/back-button.tsx:1-36` |
| F13 | Navbar search | Three `router.push` calls: `handleNavigateToResult` (`:59`, Enter on a highlighted result), Enter with a query (`:68`), `handleRecentSearchClick` (`:85`). Result rows and "View all results" are `Link`s (anchors) with `onClick={addSearchAndClose}`. Rendered in `hidden lg:block`. | `src/components/search/navbar-search.tsx:51-88`, `:145-162`; `src/components/playground/navbar.tsx:36-38` |
| F14 | Mobile search overlay | One `router.push`, on Enter (`:111`), then `close()`. Results are `UserSearchResult` links. | `src/components/search/mobile-search-overlay.tsx:106-121` |
| F15 | Page structure | The layout wraps pages in `<main id="main-content">`; `/game` nests its own `<main>` with `BackButton`, then `TypographyH1` "Create Game", then the form. The navbar also renders a `TypographyH1` ("Playground"), so "the H1" must be found inside the form's `main`, not with `document.querySelector("h1")`. `TypographyProps` has no `tabIndex`. | `src/app/[locale]/layout.tsx:80`; `src/app/[locale]/game/page.tsx:29-35`; `src/components/playground/navbar.tsx:33`; `src/components/ui/typography.tsx:4-28` |
| F16 | Other navigation on `/game` | The skip link is `href="#main-content"`. The tab bar's Links call `preventDefault` only when already active. Sign-out sets `window.location.href`. | `src/components/playground/skip-nav-link.tsx:6`; `tab-bar.tsx:76-85`; `user-avatar-menu.tsx:44` |
| F17 | Tests today | No tests for `BackButton`, `NavbarSearch`, `MobileSearchOverlay` or `CreateGameForm`. `tests/pages/game-new.spec.ts` checks the page renders and that "back to games" is a **button**; no spec submits the form or navigates from it. | `__tests__/`, `tests/pages/` |
| F18 | jsdom 28 | `pushState`, then `back()`/`forward()`, fire `popstate` asynchronously with the right state. A cancelable `beforeunload` `Event` records `defaultPrevented`. A document capture listener receives anchor clicks. Vitest's origin is `http://localhost:3000`. | probe (scratchpad) |
| F19 | Playwright | Next's default projects are Desktop Chrome, Desktop Firefox and Desktop Safari at 1280×720, so the `lg` navbar search and the tab-bar row are visible. `page.goBack()`/`goForward()` wait for a navigation event, same-document ones included. `page.close({ runBeforeUnload: true })` plus `page.on("dialog")` is the documented `beforeunload` test. | `playwright.config.ts`; `playwright-core/lib/coreBundle.js` (~`:23750`) |
| F20 | Next rewrites the current entry (review B1) | Every navigate (same URL included: no short-circuit), every **revalidating** server action, `router.refresh()` and server patches set `preserveCustomHistoryState = false`; `HistoryUpdater` then `replaceState`s the same URL **without** spreading the custom state, so `__pgGuard` is stripped from the entry the user is on. Non-revalidating actions return the old state and strip nothing. A cookie write counts as a revalidation. Token refresh writes the account cookie, so any `authQuery`/`getAccessToken` action that refreshes strips the mark; so does `createGame` (`revalidatePath`). Triggers on `/game`: the navbar's "Create Game" link (same URL), a refreshing server action, the save itself. | `router-reducer/reducers/navigate-reducer.js:144`, `server-action-reducer.js:162` and `:214-222`, `refresh-reducer.js:58`, `server-patch-reducer.js:18`; `app-router.js:37-66`; `server/web/spec-extension/adapters/request-cookies.js:112-115`; `better-auth/dist/api/routes/account.mjs` (~`:262-273`, `setAccountCookie`); `src/components/auth/actions.ts:31` |
| F21 | Reload keeps `history.state` (review M1) | After a reload, the entry still carries the old document's `__pgGuard`. Back from it is a **cross-document** traversal to the old form entry, so the new document never sees a `popstate` for it. A presence check (`__pgGuard === true`) cannot tell this document's mark from an old one. | HTML session history; planning prototype (`proto/guard.test.tsx`, "M1" describe) |
| F22 | The skip link | A plain `<a href="#main-content">`. Activating it pushes a new entry at `/en/game#main-content` whose state is `null`, fires `popstate` (state not an object), then `hashchange`. jsdom has no `history.scrollRestoration`. | `src/components/playground/skip-nav-link.tsx:6`; jsdom probe |
| F23 | Playwright cannot observe Chromium's intervention (review M2) | Chromium's `page.goBack()` is CDP `Page.navigateToHistoryEntry`, which goes to the exact entry; the "skip entries added without user activation" rule applies only to the toolbar Back button and `history.back()` from the UI. No automated case here proves or disproves the intervention. | `playwright-core/lib/coreBundle.js:38768-38777` |
| F24 | Sign-out (review M4) | `handleSignOut` awaits the server action `getKeycloakLogoutUrl()` (which deletes the session cookies, so Next re-renders `/game` with no session and `redirect("/")`s) and only then sets `window.location.href`. `beforeunload` therefore fires after the user is already signed out: "Stay" cannot keep the entries. Menu item text "Sign Out" (`auth.signOut`); the trigger is a `<button>` around `[data-slot="avatar"]`. No unit test exists for the menu. | `src/components/playground/user-avatar-menu.tsx:42-45`; `src/components/auth/actions.ts:39`; `src/app/[locale]/game/page.tsx:23-26`; `messages/en.json:14` |
| F25 | Scroll restoration is per entry and inherited | A pushed entry copies the current entry's scroll restoration mode (HTML "URL and history update steps"). Setting `manual` before and after a push would make the guard entry and every later Next-pushed entry `manual`. | HTML spec; review m2 (corrected, DC13) |

## Design corrections

| # | Design says | This plan does | Why |
|---|---|---|---|
| DC1 | §3, §11: `src/hooks/use-unsaved-changes-guard.ts`; §16: `hooks/use-unsaved-changes-guard.test.ts`. | `src/hooks/use-unsaved-changes-guard.tsx` and `__tests__/hooks/use-unsaved-changes-guard.test.tsx`. | The hook returns `dialog` as JSX, so the file must be `.tsx`. |
| DC2 | §11 item 2: Discard after a link does `router.push(href)` with the stored `href`. | Only same-origin anchors whose path is `/{locale}` or starts with `/{locale}/` are intercepted, and Discard pushes the path **without** the locale prefix (plus search and hash) through `@/i18n/navigation`'s `useRouter`. Hash-only and same-page links are not intercepted. | The anchor's `href` is already localized (`/en/games`); next-intl adds the prefix again (F9). Skipping hash-only links lets the skip link and the navbar's own "Create Game" link on `/game` work. |
| DC3 | §11 item 4: `history.pushState({ ...history.state, __pgGuard: true }, "", location.href)`. | `{ ...history.state, __NA: true, __pgGuard: DOC_TOKEN }` (the token is DC12). | Same as the design whenever the current state is Next's. After a hash link (null state), the design's state lacks `__NA`, and Next's `popstate` would **reload** the page on Forward (F6). With `__NA` and no tree, Next keeps its current tree. |
| DC4 | §11 item 3: "The hook registers itself while mounted." | It registers only **while armed**, with the handler `(go) => void` that opens the dialog. | `confirmNavigation` then needs no "is it armed" query; a clean or released form never sees chrome navigation. Behaviour is the design's. |
| DC5 (revised after review) | §11 item 4: the pass-through and the dialog act on a `popstate` that "lands on an unmarked entry with the form's URL". | The hook tracks **where it is** in refs, not only in the mark: `onGuardEntryRef` ("the guard's entry is current") and `guardHrefRef` (its URL). Both are set when it pushes, when it mounts on an entry with this document's token, and when a `popstate` lands on such an entry. It acts on a `popstate` only when that lands at exactly `guardHrefRef` **and** it was on the guard's entry before; a landing at `guardHrefRef` while not on it means the user came Forward onto an entry Next had stripped, and counts as "back on the guard's entry". A landing elsewhere clears `onGuardEntryRef`. | Without the third case, a clean form reached again by Forward needs a dead Back press. Without the ref, Next's rewrite (F20) makes the hook lose its entry (B1). Mount no longer claims "reload onto the marked entry" (F21: after a reload the old mark belongs to another document). |
| DC6 | §7.10 and §8.6: `finalFocus` is "the element focused before it opened, else the H1". | That holds for **Keep Editing**. After **Discard**, `finalFocus` returns `false` (focus is left to the navigation). The H1 gets `tabIndex={-1}`, and `TypographyH1` gains a `tabIndex` prop to carry it. | Returning focus to the navbar search input after Discard reopens its results popover over the next page. A heading without `tabIndex` cannot take focus, so the fallback would silently fail (F15). |
| DC7 | §11 signature `useUnsavedChangesGuard({ dirty, formRef })` without saying what `formRef` is for. | `formRef` locates the H1 fallback: `formRef.current.closest("main").querySelector("h1")`. | The navbar has its own H1 (F15). |
| DC8 | §11: "the same value comparison (Dates compared by time)"; §7.2 for the log form: `JSON.stringify`. | `sameFormValues` in `src/lib/form-values.ts`: null ≡ undefined, Dates by time, objects key by key. | Clearing the sport sets `null` against a default of `undefined` (F5); `JSON.stringify` would leave the form dirty. W2a-14 can reuse it. |
| DC9 | §7.2 for W2a-14: `useUnsavedChangesGuard({ dirty: dirty && !savedRef.current, formRef })`. | Not built here, but noted for W2a-14: reading `savedRef.current` during render fails `react-hooks/refs`. The hook's own `released` is state plus a ref for the same reason. | Lint probe. |
| DC10 (revised after review) | §16.2 lists Playwright cases; nothing about Escape or `beforeunload`. | The spec adds "Escape keeps editing and the next Back still asks" and "closing a changed form raises the browser's prompt". | The Escape case proves only that Escape means Keep Editing and that the next Back asks again under Playwright. It proves nothing about Chromium's intervention (F23); that is the owner's manual check (D9). `beforeunload` cannot be tested in jsdom beyond the event flag. |
| DC11 | §11 item 4 assumes the marked entry keeps its state until the user leaves. | The hook re-marks the current entry with `replaceState` on the next input when it knows (from `onGuardEntryRef`) that it is on its entry but the mark is gone; `release` pops whenever `onGuardEntryRef` is set, mark or not; after a Discard from Back it keeps going back while the landing entry has the form's path and search (at most 10 steps). | Next strips the mark on same-URL navigation, revalidating actions (including any token refresh) and the save (F20); the skip link adds an extra same-path entry (F22). Without this, Discard leaves the user on the form and Back after a save needs a dead press (review B1). Proven in jsdom (Task 4) and by spec cases 9 and 10. |
| DC12 | §11 item 4: `__pgGuard: true`. | `__pgGuard` holds a per-document token (`DOC_TOKEN`, created once per module load). Only an entry with **this** token is "the guard's entry". `onBeforeUnload` returns early once `release` has run, before React re-renders. | After a reload the old mark belongs to another document (F21): with `true`, the new form would treat it as its own and never push. The early return stops "Leave site?" during the save's navigation if Next unloads before the re-render (review M1). |
| DC13 | Not in the design (review m2 proposes `manual` before and after the push). | `manual` before the push (marks the form's own entry), `auto` right after it (the guard entry), `auto` again when `release`'s pop lands, `auto` on whatever entry the form mounts on, and `auto` right before the guard's own `history.back()` in the clean pass-through and in Discard after Back. | Modes are per entry and inherited on push (F25): the reviewer's version would make every later page `manual`. This version stops Back from restoring the scroll saved at the first input, and puts the own entry back to `auto` whenever the form mounts on it or the guard itself leaves it, so no page pushed later copies `manual` (re-check R-M1: reload then Back, a new tab with nothing behind, Forward onto the own entry). A Back from the guard entry to the own entry does not remount the form, so the no-jump reason still holds. |
| DC14 | §21: one W2a-2 pull request. | Three, merged in order: W2a-2a-i (Tasks 1–4, gate 4G: the hook, jsdom only, unused), W2a-2a-ii (Tasks 5–7: the create form and the three-engine spec), W2a-2b (Tasks 8–9: shared chrome and Sign Out). | Size: one PR would be ≈ 2,255 changed lines, two would leave ≈ 1,865 in the first, against a ~1,200 limit (D10). A ruling. |
| DC15 | §11 item 3: "Sign-out is a full-page navigation and is covered by `beforeunload`." | Sign Out goes through `confirmNavigation` (W2a-2b). | The prompt comes after the session is already gone, so "Stay" cannot keep the entries (F24, review M4). |

## Decisions

### D1. `src/lib/navigation-guard.ts` (Task 1)

```ts
type NavigationGuard = (go: () => void) => void;

let activeGuard: NavigationGuard | null = null;

export function registerNavigationGuard(guard: NavigationGuard): () => void {
  activeGuard = guard;
  return () => {
    if (activeGuard === guard) activeGuard = null;
  };
}

export function confirmNavigation(go: () => void): void {
  if (activeGuard) {
    activeGuard(go);
  } else {
    go();
  }
}
```

- One guard at a time: a second `register` replaces the first. Only the hook registers, and only while armed (DC4).
- **One guarded form per screen** (Task 1 review, m2). The single slot and D4 as a whole assume it: with two guarded forms mounted together, Discard in one would release the other's input without asking. No screen has two; a screen that needs two needs a different design, not a second `register`. The W2a-2a-ii PR description states this.
- The returned unregister removes the guard only if it is still the active one. A form that unmounts after another one mounted must not remove the newer guard.
- No `"use client"`: it is plain module state, imported only by client components.

### D2. `src/lib/form-values.ts` (Task 1)

```ts
export function sameFormValues(a: unknown, b: unknown): boolean {
  if (a == null || b == null) return a == null && b == null;
  if (a instanceof Date || b instanceof Date) {
    return a instanceof Date && b instanceof Date && a.getTime() === b.getTime();
  }
  if (typeof a !== "object" || typeof b !== "object") return Object.is(a, b);
  const prototype = Object.getPrototypeOf(a);
  if (prototype !== Object.getPrototypeOf(b)) return false;
  if (prototype !== Object.prototype && prototype !== Array.prototype && prototype !== null) {
    return Object.is(a, b);
  }
  const left = a as Record<string, unknown>;
  const right = b as Record<string, unknown>;
  const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
  return [...keys].every((key) => sameFormValues(left[key], right[key]));
}
```

- Anything that is not a plain object or an array (a `File`, a `Map`, a class instance other than `Date`) compares by identity, and an array never equals an object (Task 1 review, m1; added in fix round 1 with the tests "compares arrays index by index, so length and order count" and "compares anything that is not plain data by identity, and never equals an array to an object"). Without it two different files compared equal, which would lose an upload form's input without asking.

- Arrays compare index by index through the same object branch (their keys are the indexes). The create form has no arrays; the log form will.
- `false` is not `undefined`: a switch turned on and off again stays a change (D7).

### D3. `src/components/game/discard-changes-dialog.tsx` (Task 1)

```tsx
"use client";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useTranslations } from "next-intl";
import { useRef } from "react";

interface DiscardChangesDialogProps {
  open: boolean;
  onKeepEditing: () => void;
  onDiscard: () => void;
  finalFocus: () => HTMLElement | boolean;
}

export function DiscardChangesDialog({ open, onKeepEditing, onDiscard, finalFocus }: DiscardChangesDialogProps) {
  const t = useTranslations("game.discard");
  const keepEditingRef = useRef<HTMLButtonElement>(null);

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onKeepEditing();
      }}
    >
      <AlertDialogContent initialFocus={keepEditingRef} finalFocus={finalFocus}>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("title")}</AlertDialogTitle>
          <AlertDialogDescription>{t("description")}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel ref={keepEditingRef} className="min-h-11 px-3">
            {t("cancel")}
          </AlertDialogCancel>
          <AlertDialogAction variant="destructive" className="min-h-11 px-3" onClick={onDiscard}>
            {t("confirm")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
```

- Controlled. Keep Editing (a `Close`) and Escape both reach `onOpenChange(false)` → `onKeepEditing`. Discard does not close through `onOpenChange`: the hook closes it by setting `open` to false, so `onKeepEditing` never runs after Discard (a Discard must push no entry).
- Keep Editing is first in the DOM and gets `initialFocus` (§8.6 rule 1). Base UI's default would focus the first tabbable element anyway on a mouse or keyboard open, but not on a touch open, so `initialFocus` stays. Removing it fails no jsdom test; `initialFocus={false}` does (Task 1's mutation). On phones the footer's `flex-col-reverse` shows Discard on top and Keep Editing at the bottom, as every other alert dialog in the app does.
- No pending state and no error area: Discard cannot fail.

### D4. `useUnsavedChangesGuard` (Tasks 2, 3 and 4)

File `src/hooks/use-unsaved-changes-guard.tsx`, `"use client"`. Final code after Task 4 (Tasks 2 and 3 build the subsets described below the code):

```tsx
"use client";

import { DiscardChangesDialog } from "@/components/game/discard-changes-dialog";
import { useRouter } from "@/i18n/navigation";
import { registerNavigationGuard } from "@/lib/navigation-guard";
import { useLocale } from "next-intl";
import { useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from "react";

const GUARD_BROWSER_BACK = true;
const RELEASE_TIMEOUT_MS = 1000;
const DISCARD_WALK_LIMIT = 10;
const DOC_TOKEN = `${Date.now()}-${Math.random()}`;

type PendingLeave =
  | { kind: "back" }
  | { kind: "link"; path: string }
  | { kind: "navigate"; go: () => void };

interface UnsavedChangesGuardOptions {
  dirty: boolean;
  formRef: RefObject<HTMLFormElement | null>;
}

export interface UnsavedChangesGuard {
  dialog: ReactNode;
  release: () => Promise<void>;
  confirmNavigation: (go: () => void) => void;
  onUserInput: () => void;
}

function guardToken(state: unknown): unknown {
  return typeof state === "object" && state !== null ? (state as { __pgGuard?: unknown }).__pgGuard : undefined;
}

function pathOf(href: string): string {
  const url = new URL(href);
  return `${url.pathname}${url.search}`;
}

function linkPath(event: MouseEvent, locale: string): string | null {
  if (event.defaultPrevented || event.button !== 0) return null;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return null;
  const anchor = event.target instanceof Element ? event.target.closest("a[href]") : null;
  if (!(anchor instanceof HTMLAnchorElement)) return null;
  if ((anchor.target !== "" && anchor.target !== "_self") || anchor.hasAttribute("download")) return null;
  const url = new URL(anchor.href);
  const here = window.location;
  if (url.origin !== here.origin) return null;
  if (url.pathname === here.pathname && url.search === here.search) return null;
  const prefix = `/${locale}`;
  if (url.pathname !== prefix && !url.pathname.startsWith(`${prefix}/`)) return null;
  return `${url.pathname.slice(prefix.length) || "/"}${url.search}${url.hash}`;
}

export function useUnsavedChangesGuard({ dirty, formRef }: UnsavedChangesGuardOptions): UnsavedChangesGuard {
  const router = useRouter();
  const locale = useLocale();
  const [released, setReleased] = useState(false);
  const [pending, setPending] = useState<PendingLeave | null>(null);
  const pendingRef = useRef<PendingLeave | null>(null);
  const releasedRef = useRef(false);
  const releasingRef = useRef<Promise<void> | null>(null);
  const onGuardEntryRef = useRef(false);
  const guardHrefRef = useRef<string | null>(null);
  const discardWalkRef = useRef(0);
  const discardPathRef = useRef("");
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const leavingRef = useRef(false);
  const armed = dirty && !released;

  const showDialog = useCallback((leave: PendingLeave | null) => {
    pendingRef.current = leave;
    setPending(leave);
  }, []);

  const ask = useCallback(
    (leave: PendingLeave) => {
      if (pendingRef.current === null) {
        const active = document.activeElement;
        returnFocusRef.current = active instanceof HTMLElement && active !== document.body ? active : null;
      }
      leavingRef.current = false;
      showDialog(leave);
    },
    [showDialog],
  );

  const disarm = useCallback(() => {
    releasedRef.current = true;
    setReleased(true);
  }, []);

  const pushGuardEntry = useCallback(() => {
    if (!GUARD_BROWSER_BACK || releasedRef.current || guardToken(window.history.state) === DOC_TOKEN) return;
    const state = { ...window.history.state, __NA: true, __pgGuard: DOC_TOKEN };
    if (onGuardEntryRef.current) {
      window.history.replaceState(state, "", window.location.href);
    } else {
      window.history.scrollRestoration = "manual";
      window.history.pushState(state, "", window.location.href);
      window.history.scrollRestoration = "auto";
    }
    onGuardEntryRef.current = true;
    guardHrefRef.current = window.location.href;
  }, []);

  const release = useCallback((): Promise<void> => {
    if (releasingRef.current) return releasingRef.current;
    disarm();
    const popped = onGuardEntryRef.current
      ? new Promise<void>((resolve) => {
          const done = () => {
            window.history.scrollRestoration = "auto";
            window.removeEventListener("popstate", done);
            window.clearTimeout(timer);
            resolve();
          };
          const timer = window.setTimeout(done, RELEASE_TIMEOUT_MS);
          window.addEventListener("popstate", done);
          window.history.back();
        })
      : Promise.resolve();
    releasingRef.current = popped;
    return popped;
  }, [disarm]);

  const confirmNavigation = useCallback(
    (go: () => void) => {
      if (armed) ask({ kind: "navigate", go });
      else go();
    },
    [armed, ask],
  );

  useEffect(() => {
    window.history.scrollRestoration = "auto";
    if (guardToken(window.history.state) !== DOC_TOKEN) return;
    onGuardEntryRef.current = true;
    guardHrefRef.current = window.location.href;
  }, []);

  useEffect(() => {
    if (!GUARD_BROWSER_BACK) return;
    function returnToGuardEntry() {
      onGuardEntryRef.current = true;
      if (pendingRef.current?.kind === "back") showDialog(null);
    }
    function onPopState(event: PopStateEvent) {
      const here = window.location.href;
      if (discardWalkRef.current > 0) {
        if (pathOf(here) === discardPathRef.current && discardWalkRef.current < DISCARD_WALK_LIMIT) {
          discardWalkRef.current += 1;
          window.history.back();
        } else {
          discardWalkRef.current = 0;
        }
        return;
      }
      if (releasedRef.current) return;
      if (guardToken(event.state) === DOC_TOKEN) {
        guardHrefRef.current = here;
        returnToGuardEntry();
        return;
      }
      if (here !== guardHrefRef.current) {
        onGuardEntryRef.current = false;
        return;
      }
      if (!onGuardEntryRef.current) {
        returnToGuardEntry();
        return;
      }
      onGuardEntryRef.current = false;
      if (armed) {
        ask({ kind: "back" });
      } else {
        window.history.scrollRestoration = "auto";
        window.history.back();
      }
    }
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [armed, ask, showDialog]);

  useEffect(() => {
    if (!armed) return;
    function onClick(event: MouseEvent) {
      const path = linkPath(event, locale);
      if (path === null) return;
      event.preventDefault();
      ask({ kind: "link", path });
    }
    function onBeforeUnload(event: BeforeUnloadEvent) {
      if (releasedRef.current) return;
      event.preventDefault();
    }
    document.addEventListener("click", onClick, true);
    window.addEventListener("beforeunload", onBeforeUnload);
    const unregister = registerNavigationGuard((go) => ask({ kind: "navigate", go }));
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("beforeunload", onBeforeUnload);
      unregister();
    };
  }, [armed, ask, locale]);

  function keepEditing() {
    pushGuardEntry();
    showDialog(null);
  }

  async function discard() {
    const leave = pendingRef.current;
    if (leave === null) return;
    leavingRef.current = true;
    showDialog(null);
    if (leave.kind === "back") {
      disarm();
      discardPathRef.current = pathOf(window.location.href);
      discardWalkRef.current = 1;
      window.history.scrollRestoration = "auto";
      window.history.back();
      return;
    }
    await release();
    if (leave.kind === "link") router.push(leave.path);
    else leave.go();
  }

  function finalFocus(): HTMLElement | boolean {
    if (leavingRef.current) return false;
    const target = returnFocusRef.current;
    if (target?.isConnected) return target;
    return formRef.current?.closest("main")?.querySelector<HTMLElement>("h1") ?? true;
  }

  return {
    dialog: (
      <DiscardChangesDialog open={pending !== null} onKeepEditing={keepEditing} onDiscard={discard} finalFocus={finalFocus} />
    ),
    release,
    confirmNavigation,
    onUserInput: pushGuardEntry,
  };
}
```

This code passed `tsc`, this repo's ESLint (as `src/hooks/use-unsaved-changes-guard.tsx`) and 37 prototype tests in jsdom (hook, create form and dialog). The simplifier may reshape it but not change behaviour.

**Task 2's subset** (no history at all). Leave out:
- `GUARD_BROWSER_BACK`, `RELEASE_TIMEOUT_MS`, `DISCARD_WALK_LIMIT`, `DOC_TOKEN`, `guardToken`, `pathOf`;
- the `{ kind: "back" }` member of `PendingLeave`, and with it the whole `if (leave.kind === "back") { … }` branch of `discard` (m10: no dangling `"back"` reference);
- `releasingRef`, `onGuardEntryRef`, `guardHrefRef`, `discardWalkRef`, `discardPathRef`, `pushGuardEntry`, both history effects, and `onUserInput` (absent from the interface until Task 3);
- `ask`'s `if (pendingRef.current === null)` (Task 2's `ask` always saves the focus target);
- `onBeforeUnload`'s early return (Task 4).

In Task 2, `release` is `useCallback(() => { disarm(); return Promise.resolve(); }, [disarm])` and `keepEditing` is `showDialog(null)`.

**Task 3's subset** (core browser Back). Task 2 plus:
- `GUARD_BROWSER_BACK`, `RELEASE_TIMEOUT_MS`, `DOC_TOKEN`, `guardToken`, the `"back"` member, `onGuardEntryRef`, `guardHrefRef`, `onUserInput`;
- `pushGuardEntry` as: `if (!GUARD_BROWSER_BACK || releasedRef.current || onGuardEntryRef.current) return;` then `pushState({ ...window.history.state, __NA: true, __pgGuard: DOC_TOKEN }, "", href)`, `onGuardEntryRef.current = true`, `guardHrefRef.current = href` (no `replaceState` branch, no scroll lines);
- `release` that pops when `onGuardEntryRef.current` (no `releasingRef`, no scroll line in `done`);
- the mount effect as written, without its first line (`window.history.scrollRestoration = "auto";` is Task 4's);
- `onPopState` as: `if (releasedRef.current) return;` a landing with this token sets `guardHrefRef` and `onGuardEntryRef = true` and returns; a landing at another URL returns; a landing at `guardHrefRef` sets `onGuardEntryRef = false` and asks (armed) or calls `window.history.back()` (clean, with no scroll line). No walk, no `returnToGuardEntry`, no stripped-entry branch;
- `discard`'s `"back"` branch as `disarm(); window.history.back(); return;`;
- `keepEditing` as written (`pushGuardEntry(); showDialog(null);`).

Task 4 brings the code to the version above.

**States and transitions** (each row is pinned by a named test in Tasks 2–5; "own entry" is the form's entry before the push, "guard entry" the pushed one):

| State | Event | Result |
|---|---|---|
| any | mount | the entry it mounts on is set to scroll `auto` (an own entry left `manual` by an earlier document, a reload or a dead `back()` is reset, so no later page copies `manual`); nothing pushed; `onGuardEntryRef` and `guardHrefRef` are set only if the current entry carries **this document's** token (a remount after Forward or a client navigation back to it), never for another document's mark (after a reload, F21) |
| not on the guard entry, not released | first `onUserInput` (input, change or click inside the form, including portaled popovers) | own entry set to scroll `manual`; one entry pushed with the same URL, state `{ …current, __NA: true, __pgGuard: DOC_TOKEN }`; guard entry set to `auto`; `onGuardEntryRef` true |
| on the guard entry, token present | more `onUserInput` | nothing |
| on the guard entry, token stripped by Next (F20) | `onUserInput` | `replaceState` re-marks the same entry; `history.length` unchanged |
| released | `onUserInput` | nothing |
| clean (`dirty` false) or released | link click, `confirmNavigation`, `beforeunload` | navigation proceeds; `confirmNavigation` calls `go()` synchronously |
| armed | in-app link click (D4 `linkPath` non-null) | `preventDefault`; dialog opens (`link`) |
| armed | hash-only, same page, other origin, outside `/{locale}`, `target="_blank"`, `download`, modifier key, non-left button, already prevented | not intercepted |
| armed | `confirmNavigation(go)` (hook or lib) | dialog opens (`navigate`) |
| armed | `beforeunload` | `preventDefault()`, so the browser prompts |
| `release()` called, React not yet re-rendered | `beforeunload` | passes (`releasedRef` early return) |
| on the guard entry (mark present or stripped) | Back: `popstate` onto the entry at `guardHrefRef` without this token, while armed | `onGuardEntryRef` false; dialog opens (`back`) |
| same | same Back while clean | own entry set to scroll `auto`, then `history.back()` once more: one press leaves |
| not on the guard entry | `popstate` onto an entry with this token (Forward) | `guardHrefRef` = its URL, `onGuardEntryRef` true, an open `back` dialog closes; never `history.back()` |
| not on the guard entry | `popstate` onto the entry at `guardHrefRef` without this token (Forward onto a stripped guard entry) | same as the row above |
| any not released | `popstate` onto any other URL (another page, or the skip link's `#main-content` entry) | `onGuardEntryRef` false; nothing else |
| dialog open | Keep Editing or Escape | dialog closes; `pushGuardEntry()` (pushes again only if Back took the guard entry away); focus returns to the element focused before the **first** dialog of this run opened, if still connected, else the H1 inside the form's `<main>` (`tabIndex={-1}`), else Base UI's default |
| dialog open | another `ask` (e.g. Back while a link dialog is open) | the pending leave is replaced; the saved focus target is kept |
| dialog open (`back`) | Discard | disarmed; own entry set to scroll `auto`; `history.back()`; while the landing entry has the form's path and search, `history.back()` again (at most 10 steps); stops at the first other path; no entry pushed; focus not moved |
| dialog open (`link`) | Discard | `await release()`, then `router.push(path without locale)` |
| dialog open (`navigate`) | Discard | `await release()`, then `go()` |
| on the guard entry (mark present or stripped) | `release()` | disarmed; `history.back()`; resolves on the next `popstate` (ignored by the dialog logic, because `releasedRef` is set) or after 1,000 ms; sets scroll `auto` on the landing entry |
| not on the guard entry | `release()` | disarmed; resolves at once; no `history.back()` |
| `release()` in flight | `release()` again | the same promise; no second `history.back()` |

**Why the push happens only in `onUserInput` (Adv M3).** Chromium lets the toolbar Back button skip an entry that was pushed without a user activation. Input, change and click are activations; mount effects are not. Keep Editing's click is an activation. Escape is not (HTML spec: keydown other than Escape), so the re-push after Escape is the one push that could be skipped. **No automated test proves or disproves this** (F23). The owner's manual check in a real Chrome window (D9) is the only evidence; the build does not wait for it.

**Engine-independent pieces** are proven in jsdom (Tasks 2–5). **Engine-dependent pieces** (Next's handling of the copied state, Next's rewrites, `popstate` timing, the reload, the real `beforeunload` prompt, scroll modes) are proven by `create-form-guard.spec.ts` (Task 6). Chromium's intervention is proven by neither.

**Known limits, documented in the W2a-2a-ii PR (the first where a user can meet them), not fixed:**
- A **clean** form re-entered by Back or Forward onto a guard entry that Next had stripped, after the component was unmounted and mounted again, gives one dead Back press (no data at risk: the form is clean).
- After a reload, the old document's form entry is still in the history; Back shows it once (an empty form, no dialog) before reaching the previous page (F21). **Discard from Back after a reload** also lands there, on the old document's empty form, not on the page before the form: the walk's first step is a cross-document traversal, and the walk ends with the document. One more Back leaves (re-check R-m1).
- Two fast Back presses, or a long-press history jump, pass the dialog (the second traversal is not blocked) (m7).
- **A variant of m7 through the skip link** (W2a-2a-i whole-branch review; reachable in the app with the form mounted throughout): activate the skip link, type, press Back, press Back again while the dialog is open, press Forward, type. The stripped-entry branch then takes the form's own entry for the guard entry, and the next two Back presses leave without a dialog. Not fixed: it needs the second Back of m7 first, and closing it means telling the own entry from the guard entry after Next has stripped the mark, which is a design change. Task 6 tries the sequence in real browsers and records what each does.
- **Two guarded forms on one screen fail silently** (D1's rule broken): when a clean form's input created the marked entry, Back passes through and the dirty form is left without a dialog; when both are armed, a link opens one dialog. The rule is one guarded form per screen.
- Links are caught only under `/{locale}` (the guard assumes `localePrefix: "always"`), and Discard after a link calls `router.push(path)`, dropping a Link's own `replace` or `scroll` props (no Link in the app sets them today).
- A form opened in a new tab has nothing behind it: Discard after Back stays on the form, with focus on `<body>` (m7). The walk's `history.back()` then brings no `popstate`, so `discardWalkRef` stays at 1, and a later Forward onto the guard entry is taken as a walk step and sent back to the same form. The form is already released, so nothing is lost (re-check R-m1).
- If an engine does not fire `popstate` on a fragment navigation, spec case 10 fails; that is a stop-and-report (D9), not grounds for a `hashchange` mechanism.

### D5. Messages (`messages/en.json`, Task 1)

Inside `"game"`, directly after `"deleteConfirmation": { … }`:

```json
"discard": {
  "title": "Discard this game?",
  "description": "What you’ve entered will be lost.",
  "confirm": "Discard",
  "cancel": "Keep Editing"
},
```

The apostrophe in "you’ve" is U+2019 (as §14 has it). No other key changes.

### D6. Typography and the create page (Task 5)

- `src/components/ui/typography.tsx`: `TypographyH1` takes `TypographyProps & { tabIndex?: number }` and passes `tabIndex={tabIndex}` to its `Tag`. `TypographyProps` and the other components are unchanged.
- `src/app/[locale]/game/page.tsx`: `<TypographyH1 className="mb-8" tabIndex={-1}>{t("game.createTitle")}</TypographyH1>`. Nothing else on the page changes. `BackButton` there keeps its button form (no `href`).
- No `focus-visible:outline-none` on the H1. After a keyboard Escape, Keep Editing may fall back to the H1 and the browser may draw a focus outline on it (review m8). Whether a programmatic focus target should show one is cosmetic and an owner and design call; it is listed in the W2a-2a-ii PR's owner questions, not decided here.

### D7. The create form (Task 5)

In `src/components/game/create-game-form.tsx`:

- Move today's inline default object (F1) unchanged into a module-level `function createDefaultValues()` that returns it (each `as` cast kept).
- In the component: `const [defaults] = useState(createDefaultValues);` and `useForm({ defaultValues: defaults, … })`. The start date is now created once per mount.
- After `selectedSportType`:
  ```tsx
  const formRef = useRef<HTMLFormElement>(null);
  const dirty = useStore(form.store, (s) => !sameFormValues(s.values, defaults));
  const guard = useUnsavedChangesGuard({ dirty, formRef });
  ```
- On success: `await guard.release();` as the first statement inside `if (result.success && result.gameId) {`, before the toast and `router.push`. The `push` stays (replace is W2a-14's).
- The `<form>` gets `ref={formRef}`, `onInputCapture={guard.onUserInput}`, `onChangeCapture={guard.onUserInput}`, `onClickCapture={guard.onUserInput}`.
- The component returns a fragment: `<>` `<form …>…</form>` `{guard.dialog}` `</>`. The dialog **must** be outside the `<form>` element (F11).
- Imports: `useRef` from `react`, `sameFormValues` from `@/lib/form-values`, `useUnsavedChangesGuard` from `@/hooks/use-unsaved-changes-guard`.

**What "dirty" means, field by field** (all from `sameFormValues` against the state defaults):

| Field | Default | Dirty when | Clean again when |
|---|---|---|---|
| sport | `undefined` | a sport is chosen | cleared (`null` ≡ `undefined`) |
| format | `undefined` | a format is chosen | the sport changes (the listener resets it to `undefined`) |
| start date | the mount time | a different time or a calendar day is picked (a calendar pick zeroes the seconds, so picking today's date is a change) | the time input is set back to the same HH:mm (the time input keeps the default's seconds and milliseconds) |
| periods, best-of, points, innings and other numbers | `undefined` | a number is entered | the input is emptied (`undefined`) |
| tiebreak, win-by-two switches | `undefined` | turned on | never by turning off (`false` ≠ `undefined`; the form then sends `false`) |
| scoring type | `undefined` | chosen | — |
| location | `undefined` | picked | cleared (`onClear` → `undefined`) |
| visibility | `PUBLIC` | another choice | set back to Public |
| stat entry mode | `OPEN` | another choice | set back to Open |

### D8. `BackButton`, navbar search, mobile search, Sign Out (Task 8, W2a-2b)

- `src/components/game/back-button.tsx`:
  - `interface BackButtonProps { label: string; href?: string; }`.
  - With `href`: `<Link href={href} className={cn(buttonVariants({ variant: "ghost" }), "gap-1.5 text-muted-foreground")}><ArrowLeft className="size-4" aria-hidden="true" />{label}</Link>` (`Link` from `@/i18n/navigation`). An anchor, so the guard's link interception covers it.
  - Without `href`: today's `<button>`, with `aria-hidden="true"` now explicit on the arrow, and `handleClick` becomes `confirmNavigation(() => { if (document.referrer.startsWith(window.location.origin)) router.back(); else router.push("/games"); })`. Today's logic is unchanged inside `go`.
  - Callers: `src/app/[locale]/game/page.tsx:31` and `src/app/[locale]/game/[id]/page.tsx:447`. Both stay as they are (button form). No caller passes `href` in W2a-2b.
- `src/components/search/navbar-search.tsx`: each of the three `router.push(…)` calls (F13) becomes `confirmNavigation(() => router.push(…))` with the same argument. `addSearch` and `setIsOpen(false)` around them still run at once. The result rows and "View all results" are anchors, covered by the link interception; they are not changed.
- `src/components/search/mobile-search-overlay.tsx`: the one `router.push` on Enter (F14) becomes `confirmNavigation(() => router.push(…))`; `addSearch` and `close()` still run at once.
- `src/components/playground/user-avatar-menu.tsx` (DC15, F24): the Sign Out item becomes `<DropdownMenuItem onClick={() => confirmNavigation(() => void handleSignOut())}>`. `handleSignOut` itself is unchanged, so with no armed form it runs at once exactly as today. With an armed form, Keep Editing never calls the server action, so the session survives; Discard releases the guard (no `beforeunload` prompt, DC12) and then signs out.
- `confirmNavigation` is imported from `@/lib/navigation-guard`.

### D9. The R1 fallback: built as designed, observed, not taken

- **The primary design is built** (`GUARD_BROWSER_BACK = true`).
- **What the fallback is.** Setting `GUARD_BROWSER_BACK = false` makes `onUserInput` push nothing, removes the `popstate` listener and makes `release` resolve at once. Links, `confirmNavigation`, `beforeunload` and the dialog keep working. Browser Back then leaves a changed form **without asking**. Until W2a-16 ships drafts, that loses the entries. This PR does not switch it, and no test covers the `false` branch.
- **The harness is settled before any guard case runs** (Task 6 Step 0). A throwaway control probe, specified exactly in Task 6, runs on **Firefox and WebKit only** (never Chromium) and records whether `page.goBack()`/`goForward()` resolve on a same-URL step on a page with no guard. Its result alone decides, per engine, whether the spec's `browserBack`/`browserForward` use Playwright's traversal or the scripted helper. Chromium always uses `goBack`/`goForward`; cross-document steps (the reload case) always use `goBack` on every engine. **The implementer has no mid-run discretion** to change the helper after seeing a guard failure.
- **The observation that means the fallback may be needed (R1).** Use Task 6's three-engine runs of `create-form-guard.spec.ts`: the normal run, then `--repeat-each=5 --retries=0 --workers=2`. The browser-history cases are spec cases 2, 4, 5, 6, 8, 9, 10, 11 and 12 (Task 6). On any engine:
  - a failure with the infrastructure signature (Global Constraints) is re-run once under the lock with `--workers=1 --retries=0`; if it passes, it is recorded and is not R1;
  - **any other failure or flake of a browser-history case is R1: stop and report** to the controller with the engine, the case, the failing assertion, the symptom below that it matches (or "none of these") and the log path. Do not fix, retry, re-word or skip the case, and do not change `GUARD_BROWSER_BACK` or the helpers.

  The symptoms:
  - Back leaves without the dialog;
  - after Keep Editing (or Escape), the next Back leaves without asking;
  - Discard does not reach the page before the form;
  - a clean form needs two Back presses, or Forward bounces;
  - the page reloads (values lost) on Back or Forward;
  - after a save or a reload, Back lands somewhere other than the case says.

  **Taking the fallback needs the owner's approval** (design §20 R1, §22). The plan does not build it.
- **The manual check (review M2).** No automated case observes Chromium's intervention (F23). The W2a-2a-ii PR (the first in which the guard can be seen) asks the owner, at the top of its description, for two checks in a real Chrome window (not Playwright):
  1. open `/en/game` from the games list, type in a field (or click a radio), press the **toolbar** Back button: expect "Discard this game?";
  2. then press Escape, then the toolbar Back again: expect the dialog again.

  The build, the review and the merge do not wait for it. A failed manual check is R1: it goes to the owner with the fallback question. The design's reason for pushing only on user input (Adv M3) stays; it is what the manual check tests.
- **What is not grounds for the fallback.**
  - Failures in the link, search, Back-button, Sign Out, close or dialog cases are bugs in their PR, to be fixed.
  - Infrastructure failures, as defined above, that pass on their one re-run.

### D10. Three pull requests, and their sizes (a ruling)

The split is ruled (DC14): **W2a-2a-i** is Tasks 1–4 and gate 4G, **W2a-2a-ii** is Tasks 5–7, **W2a-2b** is Tasks 8–9. Task numbers are the same as in the reviewed plan, so "Task 6" is still the spec; the only new number is gate 4G. Each later branch is cut from `main` only after the one before it is merged and pulled (nothing is deployed).

| PR | Task | Contents | Changed lines (with tests) |
|---|---|---|---|
| W2a-2a-i | 1 | `navigation-guard`, `form-values`, `DiscardChangesDialog`, `game.discard` | ≈ 240 |
| W2a-2a-i | 2 | the hook without browser Back: links, chrome, reload, release | ≈ 360 |
| W2a-2a-i | 3 | the hook's core browser Back and the document token (Task 3's subset of D4) | ≈ 275 |
| W2a-2a-i | 4 | the hook's robustness: Next's rewrite (B1), the reload prompt (M1), dialog-open traversals (m1), scroll (m2 and re-check R-M1), idempotent `release` (m3) | ≈ 355 |
| W2a-2a-i | 4G | ready gate | 0 |
| W2a-2a-ii | 5 | the create form, H1 focus target, failed save (m4) | ≈ 295 |
| W2a-2a-ii | 6 | the harness probe and `create-form-guard.spec.ts` on three engines (12 cases) | ≈ 340 |
| W2a-2a-ii | 7 | ready gate | 0 |
| W2a-2b | 8 | `BackButton`, navbar search, mobile search, Sign Out, 3 spec cases | ≈ 390 |
| W2a-2b | 9 | ready gate | 0 |

- **W2a-2a-i ≈ 1,230 changed lines**, at the ~1,200 limit (the re-check's R-M1 added about 40 lines to Task 4: three lines of hook code and three tests). Roughly 75% of it is tests: the hook has 24 rows of behaviour above, each pinned (the review added five), plus the B1 walk and the scroll modes. W2a-1 ran 60% over its own estimate, so it may go over; if it does, the controller reports the measured size in the PR rather than cutting the hook further (Task 3's subset is not a useful stopping point on `main`).
- **W2a-2a-ii ≈ 635 changed lines.**
- **W2a-2b ≈ 390 changed lines.**
- The hook's Back handling was split (old Task 3 into Tasks 3 and 4) to keep each task under about 350 lines; Task 2 at ≈ 360 is the only one at the edge, and it has no Back handling.
- **The cost of the cut:** `main` carries a hook with no caller for one pull request cycle (W2a-2a-i), and the three-engine R1 evidence and the owner's manual check arrive with W2a-2a-ii. Nothing in W2a-2a-i can reach a user, so nothing is at risk in between.

## File map

### W2a-2a-i (Tasks 1–4, gate 4G)

**Create**
- `src/lib/navigation-guard.ts` (Task 1)
- `src/lib/form-values.ts` (Task 1)
- `src/components/game/discard-changes-dialog.tsx` (Task 1)
- `src/hooks/use-unsaved-changes-guard.tsx` (Tasks 2, 3, 4)
- `__tests__/lib/navigation-guard.test.ts` (Task 1)
- `__tests__/lib/form-values.test.ts` (Task 1)
- `__tests__/components/game/discard-changes-dialog.test.tsx` (Task 1)
- `__tests__/hooks/use-unsaved-changes-guard.test.tsx` (Tasks 2, 3, 4)

**Modify: source**
- `messages/en.json` (Task 1)

**Modify: tests**
- none.

Nothing else. In particular: no `index.ts`, no `src/i18n/` change, no `schema.graphqls` change, no page or component outside the three files above, and no Playwright file.

### W2a-2a-ii (Tasks 5–7)

**Create**
- `__tests__/components/game/create-game-form.test.tsx` (Task 5)
- `tests/pages/create-form-guard.spec.ts` (Task 6)

**Modify: source**
- `src/components/game/create-game-form.tsx`, `src/components/ui/typography.tsx`, `src/app/[locale]/game/page.tsx` (Task 5)

**Modify: tests**
- none. `tests/pages/game-new.spec.ts` keeps passing unchanged, as a guard: "back to games" stays a button.

**Not committed:** Task 6 Step 0's probe spec `tests/pages/zz-history-probe.spec.ts` is created, run and deleted in the same step; `git status --short` must not show it afterwards.

Nothing else. In particular: no change to the hook, the dialog, `navigation-guard`, `form-values` or `messages/en.json` (they are on `main` from W2a-2a-i; a needed change there goes in its own hook-fix pull request, per "Defects found by a later pull request" in the Global Constraints, and `main` is then merged in), and none to `src/app/[locale]/game/[id]/page.tsx`, `navbar.tsx`, `tab-bar.tsx`, `alert-dialog.tsx`, `back-button.tsx`, the search components or `user-avatar-menu.tsx`.

### W2a-2b (Tasks 8–9)

**Create**
- `__tests__/components/game/back-button.test.tsx`
- `__tests__/components/search/navbar-search.test.tsx`
- `__tests__/components/search/mobile-search-overlay.test.tsx`
- `__tests__/components/playground/user-avatar-menu.test.tsx`

**Modify: source**
- `src/components/game/back-button.tsx`, `src/components/search/navbar-search.tsx`, `src/components/search/mobile-search-overlay.tsx`, `src/components/playground/user-avatar-menu.tsx`

**Modify: tests**
- `tests/pages/create-form-guard.spec.ts` (three cases added; it exists on `main` after W2a-2a-ii).

Nothing else.

---

### Task 1: Building blocks: `navigation-guard`, `form-values`, `DiscardChangesDialog` (about 240 lines; W2a-2a-i)

No visible change: nothing uses them yet.

**Hand the implementer:** Global Constraints, D1, D2, D3, D5, the File map, this task.

**Interfaces:**
- Produces: `registerNavigationGuard`, `confirmNavigation` (`@/lib/navigation-guard`); `sameFormValues` (`@/lib/form-values`); `DiscardChangesDialog` and its props (`@/components/game/discard-changes-dialog`); `game.discard.*`.

- [ ] **Step 0: Preconditions.**
  - `mkdir -p /home/kevinlee/workspace/playground/playground-web-client-w2a/.superpowers/sdd/w2a/w2a2`.
  - `git branch --show-current` is `feat/0109-w2a2-unsaved-changes-guard`; `git status --short` shows nothing outside `.claudedoc/`; `cat .superpowers/sdd/w2a/base-w2a2.txt` is `a93594505c40c0247162eb5b77c80fe78d036e8d` and `git merge-base HEAD main` equals it. Otherwise stop and report.
- [ ] **Step 1: Write the failing tests.**
  - `__tests__/lib/navigation-guard.test.ts`. Each test unregisters what it registered (keep the returned function and call it at the end, or in `afterEach` from a module-level array of unregisters):
    - `it("calls go at once when no guard is registered")`: `go` called once, synchronously. Catches: chrome navigation swallowed on every page.
    - `it("hands go to the registered guard instead of calling it")`: `const guard = vi.fn()`; register; `confirmNavigation(go)`; `guard` called with `go`; `go` not called. Catches: the guard bypassed.
    - `it("calls go at once again after the guard unregisters")`. Catches: a leaked guard after the form unmounts.
    - `it("a stale unregister does not remove a newer guard")`: register A (keep `unregisterA`), register B, call `unregisterA()`, `confirmNavigation(go)` → B called, `go` not. Catches: a remount race dropping the live guard.
  - `__tests__/lib/form-values.test.ts`:
    - `it("treats null and undefined as the same, and as different from any value")`: `(null, undefined)` true; `(undefined, "BASEBALL")` false; `(null, 0)` false. Catches: a cleared sport staying dirty.
    - `it("compares Dates by time")`: two `new Date("2026-12-14T15:30:45.123Z")` objects true; `…45.124Z` false. Catches: a re-created default date reading as a change, or a reference compare.
    - `it("never equals a Date to a non-Date")`: `(date, date.toISOString())` false; `(date, date.getTime())` false.
    - `it("compares objects key by key, ignoring keys that are undefined on one side")`: `({ a: 1, b: undefined }, { a: 1 })` true; `({ location: { city: "Austin" } }, { location: { city: "Austin" } })` true (different objects); `({ location: { city: "Austin" } }, { location: { city: "Boston" } })` false. Catches: an undone location change staying dirty, or a nested change missed.
    - `it("keeps false different from undefined")`: `({ winByTwo: false }, { winByTwo: undefined })` false. Pins D7's switch row.
  - `__tests__/components/game/discard-changes-dialog.test.tsx`. Render inside `NextIntlClientProvider locale="en" messages={messages}` with `import messages from "../../../messages/en.json"` and props `open`, `onKeepEditing = vi.fn()`, `onDiscard = vi.fn()`, `finalFocus={() => true}`:
    - `it("is an alert dialog named by its title and described by its text")`: `await screen.findByRole("alertdialog", { name: "Discard this game?" })` and `toHaveAccessibleDescription("What you’ve entered will be lost.")`. Catches: wrong keys or primitives.
    - `it("puts Keep Editing first and focuses it, with Discard destructive and both 44px tall")`: the dialog's buttons' text in DOM order is `["Keep Editing", "Discard"]`; `await waitFor(() => expect(keepEditing).toHaveFocus())`; Discard's `className` matches `/text-destructive/`; both match `/min-h-11/`. Catches: §8.6 rules 1, 4, 6.
    - `it("Keep Editing calls onKeepEditing only")`, `it("Escape calls onKeepEditing only")` (`fireEvent.keyDown(<focused Keep Editing>, { key: "Escape" })` after focus has landed), `it("Discard calls onDiscard only")`. Catches: Discard running Keep Editing's re-push, or Escape not closing (X7).
  - `messages/en.json` is edited in Step 3; the dialog tests are RED until then.
- [ ] **Step 2: RED.** `CI=1 npm test -- run __tests__/lib/navigation-guard.test.ts __tests__/lib/form-values.test.ts __tests__/components/game/discard-changes-dialog.test.tsx 2>&1 | tee …/w2a2/t1-red.log`. Expected: all three files fail to import.
- [ ] **Step 3: Implement** D1, D2, D3 and D5 exactly.
- [ ] **Step 4: GREEN.** The Step 2 command (`t1-green.log`), then `npx tsc --noEmit` and `npm run lint` (append), then the whole suite (`t1-vitest-all.log`). All pass; the whole suite is 965 + the new tests.
- [ ] **Required mutations:**
  - In `registerNavigationGuard`'s returned function, drop the `if (activeGuard === guard)` check → "a stale unregister does not remove a newer guard" fails.
  - In `sameFormValues`, replace the Date branch with `return a === b` → "compares Dates by time" fails.
  - Change the first line to `if (a === undefined || b === undefined) return a === b;` → "treats null and undefined as the same …" fails.
  - Replace `initialFocus={keepEditingRef}` with `initialFocus={false}` → "puts Keep Editing first and focuses it …" and "Escape calls onKeepEditing only" fail. (Removing the prop fails nothing, because Base UI then focuses the first tabbable element, which is Keep Editing; see D3. Verified in the planning prototype.)
  - Swap the order of `AlertDialogCancel` and `AlertDialogAction` → the same test fails.
- [ ] **Step 5: Commit** (after the checkpoint): `feat(game): add the discard-changes dialog, a navigation guard registry and a form value comparison`.

### Task 2: The guard without browser Back: links, chrome, reload, release (about 360 lines; W2a-2a-i)

No visible change: nothing uses the hook yet.

**Hand the implementer:** Global Constraints, D1, D3, D4 (in full; build only "Task 2's subset"), the File map, this task.

**Interfaces:**
- Consumes: Task 1.
- Produces: `useUnsavedChangesGuard` and `UnsavedChangesGuard` (`{ dialog, release, confirmNavigation }`) from `@/hooks/use-unsaved-changes-guard`.

- [ ] **Step 1: Write the failing tests** in `__tests__/hooks/use-unsaved-changes-guard.test.tsx`.
  - Setup:
    - `const push = vi.hoisted(() => vi.fn());`
    - `vi.mock("@/i18n/navigation", () => ({ useRouter: () => ({ push }) }));`
    - `import messages from "../../messages/en.json";`
    - In `beforeEach`: `push.mockReset()`, `window.history.pushState({ __NA: true }, "", "/en/before")`, then `window.history.pushState({ __NA: true, tree: "game" }, "", "/en/game")`.
    - `afterEach(() => vi.restoreAllMocks())` (Global Constraints, Vitest hygiene).
  - Harness component (module level, no outer reassignment):
    ```tsx
    const gamesHref = "/en/games?sort=new#top";
    const go = vi.fn();
    function Harness({ dirty }: { dirty: boolean }) {
      const formRef = useRef<HTMLFormElement>(null);
      const guard = useUnsavedChangesGuard({ dirty, formRef });
      return (
        <main>
          <h1 tabIndex={-1}>Create Game</h1>
          <form ref={formRef}>
            <input aria-label="Name" />
          </form>
          <a href={gamesHref}>Games</a>
          <button type="button" onClick={() => guard.confirmNavigation(go)}>Navigate</button>
          <button type="button" onClick={() => void guard.release()}>Release</button>
          {guard.dialog}
        </main>
      );
    }
    ```
    `renderHarness(dirty)` wraps it in `NextIntlClientProvider locale="en" messages={messages}` and returns `setDirty(d)`, which calls `rerender` with the new prop. `isArmed()` dispatches `new Event("beforeunload", { cancelable: true })` on `window` and returns `defaultPrevented`. `clickLink(name)` adds a one-off click listener on the anchor that records `event.defaultPrevented` and then calls `preventDefault()` (so jsdom does not navigate), fires `fireEvent.click`, and returns the recorded value. Reset `go` in `beforeEach`.
  - Tests in `describe("links, chrome and reload")`:
    - `it("does not arm while clean: beforeunload passes, links pass, confirmNavigation calls go at once")`. Catches: a pristine form asking.
    - `it("arms while dirty and disarms when clean again")`: `setDirty(true)` → `isArmed()` true; `setDirty(false)` → false. Catches: listeners not following `dirty`.
    - `it("asks before an in-app link and keeps the page; Keep Editing returns focus to the H1 when nothing had focus")`: dirty; `clickLink("Games")` is `true`; the alertdialog shows; Keep Editing click → dialog gone; `push` not called; `await waitFor(() => expect(heading "Create Game").toHaveFocus())`. Catches: the link not prevented; DC6/DC7 fallback.
    - `it("Discard after a link releases, then pushes the path without the locale")`: dirty, `clickLink("Games")`, Discard → `await waitFor(() => expect(push).toHaveBeenCalledWith("/games?sort=new#top"))`; afterwards `isArmed()` is false. Catches: DC2 (`/en/en/…`), a Discard that does not disarm.
    - `it.each([...])("does not intercept %s")` over anchors rendered by a small second harness that takes an `href` and extra attributes as props: `"#main-content"` (hash only), `"/en/game"` (same page), `"/en/game#top"` (same page with hash), `"https://example.com/en/games"` (other origin; the path carries the locale so the origin check is what rejects it), `"/api/health"` (outside the locale), `{ href: "/en/games", target: "_blank" }`, `{ href: "/en/games", download: "" }`, and `"/en/games"` clicked with `{ metaKey: true }` and with `{ button: 1 }`. Each: `clickLink` returns `false` and no dialog. Catches: the skip link, new tabs, downloads or external links blocked.
    - `it("asks before confirmNavigation from the shared registry, and Discard calls go once")`: dirty; `confirmNavigation(go)` imported from `@/lib/navigation-guard` (wrapped in `act`) → dialog, `go` not called; Discard → `await waitFor(() => expect(go).toHaveBeenCalledTimes(1))`. Catches: DC4 registration missing.
    - `it("asks before its own confirmNavigation, and Discard calls go once")`: the same through the "Navigate" button.
    - `it("Keep Editing returns focus to the opener; Discard leaves it alone")`:
      - Dirty. Focus "Navigate" with `.focus()`, then click it.
      - **Wait until Keep Editing has focus** (Task 2 review, I-1: without this wait focus never leaves "Navigate" and the next assertion passes before the return-focus step runs).
      - Click Keep Editing → `await waitFor(() => expect(navigate).toHaveFocus())`.
      - Click "Navigate" again and **wait until Keep Editing has focus**.
      - Click Discard → `go` called once and the dialog gone. "Navigate" and the H1 do not have focus.

      Catches: DC6 (focus pulled back after Discard), X7 (focus not returned).

      The wait before Discard is required: without it the test passes or fails depending on whether Base UI's initial focus has landed.
    - `it("release disarms: beforeunload passes, links pass and confirmNavigation calls go at once")`: dirty; click "Release"; `await waitFor(() => expect(isArmed()).toBe(false))`; link and Navigate pass. Catches: a save leaving the form armed.
    - `it("unregisters on unmount")`: dirty; `unmount()`; `confirmNavigation(go)` from the lib calls `go` at once. Catches: a dead guard blocking the next page's search.
  - Wrap direct calls that set state (`confirmNavigation` from the lib) in `act` to avoid act() warnings.
- [ ] **Step 2: RED.** `CI=1 npm test -- run __tests__/hooks/use-unsaved-changes-guard.test.tsx 2>&1 | tee …/w2a2/t2-red.log`. Expected: the file fails to import.
- [ ] **Step 3: Implement** D4's Task 2 subset in `src/hooks/use-unsaved-changes-guard.tsx`.
- [ ] **Step 4: GREEN.** Step 2's command (`t2-green.log`), `npx tsc --noEmit`, `npm run lint`, then the whole suite (`t2-vitest-all.log`). All pass.
- [ ] **Required mutations:**
  - Remove `event.preventDefault();` from `onClick` → "asks before an in-app link …" fails.
  - Replace `linkPath`'s return with `url.pathname + url.search + url.hash` → "Discard after a link … without the locale" fails.
  - Delete the same-page line (`url.pathname === here.pathname && …`) → the `#main-content` and `/en/game` rows fail.
  - Change the effect's guard to `if (!dirty) return;` (ignoring `released`) → "release disarms …" fails.
  - Delete `if (leavingRef.current) return false;` → "Keep Editing returns focus …; Discard leaves it alone" fails.
  - Remove `unregister()` from the cleanup → "unregisters on unmount" fails.
- [ ] **Step 5: Commit** (after the checkpoint): `feat(game): add the unsaved-changes guard for links, shared navigation and reload`.

### Task 3: The guard's core browser Back, the document token and `release` (about 275 lines; W2a-2a-i)

No visible change: nothing uses the hook yet.

**Hand the implementer:** Global Constraints, D4 (in full; build only "Task 3's subset"), D9, the File map, this task.

**Interfaces:**
- Consumes: Task 2.
- Produces: `onUserInput` on `UnsavedChangesGuard`; `release` that pops the guard entry; the `GUARD_BROWSER_BACK` switch (D9); `DOC_TOKEN` marks.

- [ ] **Step 1: Write the failing tests**, in a new `describe("browser Back")` in `__tests__/hooks/use-unsaved-changes-guard.test.tsx`.
  - The Harness's `<form>` gains `onInputCapture={guard.onUserInput} onChangeCapture={guard.onUserInput} onClickCapture={guard.onUserInput}`.
  - Add `function nextPopstate() { return new Promise<void>((resolve) => window.addEventListener("popstate", () => resolve(), { once: true })); }`.
  - Drive Back with `const pop = nextPopstate(); await act(async () => { window.history.back(); await pop; });`.
  - Tests:
    - `it("pushes nothing on mount and one marked entry on the first input, keeping Next's state")`: `history.length` unchanged after render; two `fireEvent.input` on "Name" → `length + 1`; `history.state` `toEqual({ __NA: true, tree: "game", __pgGuard: expect.any(String) })`; `location.pathname` still `/en/game`. Catches: a push from an effect, a second push, a lost tree.
    - `it("Back while armed asks; Keep Editing pushes the marked entry again and focuses the H1")`: dirty; click "Name"; blur the active element; Back → alertdialog; Keep Editing focused; click it → dialog gone, `typeof history.state.__pgGuard` is `"string"`, H1 focused. Catches: the core of E2; a second Back not asking.
    - `it("Discard after Back goes back once more, to the page before the form, and pushes nothing")`: spy `pushState` after the first input; Back; Discard → `await` the next `popstate`; `pathname` is `/en/before`; the spy was not called; `isArmed()` false. Catches: Discard landing on the form, or Keep Editing's push running on Discard.
    - `it("Back while clean passes through in one press")`: clean; click "Name"; spy `history.back`; Back; await a second `popstate`; `pathname` `/en/before`; spy called twice (the test's and the guard's); no dialog. Catches: GL S9's dead press.
    - `it("a clean form that reaches its marked entry by Forward passes Back through in one press")`, with real traversals (the old synthetic `PopStateEvent` test proved nothing, review m9): render clean, click "Name" (push), `unmount()`; Back (await; lands on the own entry with nothing mounted); render clean again; Forward (await; lands on the guard entry); spy `back`; Back (await), then await one more `popstate` → spy called twice, `pathname` `/en/before`. Catches: Adv N7 / DC5 (a dead press, or a bounce, after Forward).
    - `it("mounted again on this document's marked entry, Back while armed asks")`: render clean, click "Name", `unmount()`; render dirty (mounts on the guard entry); Back (await) → alertdialog. Catches: a remount on this document's entry losing the guard.
    - `it("a mark left by another document is not this form's entry: input pushes a new one")` (M1): `history.replaceState({ __NA: true, tree: "game", __pgGuard: "another-document" }, "", "/en/game")`; render dirty; `fireEvent.input` → `history.length` + 1 and `history.state.__pgGuard` is not `"another-document"`. Catches: DC12 (after a reload, the form never pushes and Back leaves without asking).
    - `it("after a reload, Back onto the entry that carries the old document's mark still asks")` (M1): the same `replaceState`; render dirty; input; Back (await) → alertdialog. Catches: a presence check treating the old mark as "Forward onto our entry".
    - `it("release pops the marked entry once and the pop neither asks nor goes back again")`: dirty; click "Name"; spy `back`; click "Release"; wait for `popstate`, then one macrotask; spy called once; `pathname` `/en/game`; no dialog. Catches: release's pop opening the dialog or passing through.
    - `it("release resolves after 1,000 ms when no popstate arrives")`: use `renderHook(() => useUnsavedChangesGuard({ dirty: true, formRef: { current: null } }), { wrapper })`, `act(() => result.current.onUserInput())`, `vi.useFakeTimers()`, stub `history.back` with `mockImplementation(() => {})`, `const resolved = vi.fn(); void result.current.release().then(resolved);`, `await vi.advanceTimersByTimeAsync(999)` → not called, `advanceTimersByTimeAsync(1)` → called. Restore real timers and the stub in `finally`. Catches: a hung save when a browser drops the `popstate`.
    - `it("release resolves at once without going back when no entry was pushed")` — **guard** (passes on Task 2's code, review m5): dirty, no input; spy `back`; `await` release (through `renderHook`) → resolved, spy not called.
    - `it("after release, input pushes nothing")` — **guard** (review m5): release then `fireEvent.input` → `history.length` unchanged.
    - `it("Discard after a link with an entry pushed goes back, waits for the pop, then pushes")` (M3): before rendering, `const order: string[] = []`; spy `history.back` with a call-through implementation that records `"back"` (`const nativeBack = window.history.back.bind(window.history)`); `window.addEventListener("popstate", onPop)` where `onPop` records `"popstate"` (removed at the end); `push.mockImplementation(() => order.push("push"))`. Dirty; input; `clickLink("Games")`; Discard; `await waitFor(() => expect(order).toEqual(["back", "popstate", "push"]))`. Catches: §11 item 5 (a push before the pop lands strands the guard entry).
- [ ] **Step 2: RED.** `CI=1 npm test -- run __tests__/hooks/use-unsaved-changes-guard.test.tsx 2>&1 | tee …/w2a2/t3-red.log`. Expected: every new test fails except the two guards; Task 2's tests pass.
- [ ] **Step 3: Implement** D4's Task 3 subset.
- [ ] **Step 4: GREEN.** Step 2's command (`t3-green.log`), `tsc`, lint, the whole suite (`t3-vitest-all.log`).
- [ ] **Required mutations:**
  - Push `{ ...window.history.state, __NA: true }` without `__pgGuard` → "mounted again on this document's marked entry …", "a clean form that reaches its marked entry by Forward …" and "pushes nothing on mount and one marked entry …" fail.
  - Remove `guardHrefRef.current = here` from the `popstate` handler's token branch → "a clean form that reaches its marked entry by Forward …" fails.
  - In the mount effect, test for presence (`guardToken(window.history.state) === undefined`) instead of `!== DOC_TOKEN` → "a mark left by another document …" fails.
  - In `onPopState`, test for presence (`guardToken(event.state) !== undefined`) instead of `=== DOC_TOKEN` → "after a reload, Back onto the entry that carries the old document's mark still asks" fails.
  - Replace `else window.history.back();` with nothing → "Back while clean passes through in one press" fails.
  - Make `keepEditing` only `showDialog(null)` → "Back while armed asks; Keep Editing pushes …" fails.
  - In `release`, call `done()` right after `window.history.back()` (resolve before the pop lands) → "Discard after a link … goes back, waits for the pop, then pushes" fails (order `back`, `push`, `popstate`).
  - Set `GUARD_BROWSER_BACK = false` → most of this describe fails (proves the switch is live).
- [ ] **Step 5: Commit** (after the checkpoint): `feat(game): let the unsaved-changes guard catch the browser's Back without bouncing Forward`.

### Task 4: The guard survives Next's rewrites, reloads and traversals with the dialog open (about 355 lines; W2a-2a-i)

No visible change: nothing uses the hook yet.

**Hand the implementer:** Global Constraints, D4 (in full; build the final code), D9, the File map, this task.

**Interfaces:**
- Consumes: Task 3.
- Produces: the final D4 hook (re-mark, Discard walk, `returnToGuardEntry`, `pendingRef`-kept focus, scroll modes, idempotent `release`, `beforeunload` early return). The interface does not change.

- [ ] **Step 1: Write the failing tests** in `__tests__/hooks/use-unsaved-changes-guard.test.tsx`.
  - The Harness gains `<a href="#main-content">Skip</a>` (after "Games"). A module-level `function strip() { window.history.replaceState({ __NA: true, tree: "rewritten" }, "", window.location.href); }` simulates Next's rewrite (F20).
  - `describe("Next rewrites the marked entry")` (B1, DC11):
    - `it("the next input re-marks the entry without a second push, and release still pops once")`: dirty; input "a"; read `history.length`; `strip()`; input "ab" → length unchanged, `history.state` `toEqual({ __NA: true, tree: "rewritten", __pgGuard: expect.any(String) })`; spy `back`; click "Release", await `popstate` → spy called once, `history.state` `toEqual({ __NA: true, tree: "game" })`. Catches: a second push (Back would need two presses).
    - `it("with the mark stripped and no input since, release still pops once")` — **guard** (Task 3's `release` already pops on the ref): dirty; click "Name"; `strip()`; release → `back` once, state `{ __NA: true, tree: "game" }`.
    - `it("with the mark stripped, Back while armed still asks")` — **guard**: dirty; click; `strip()`; Back → alertdialog.
    - `it("Forward onto a stripped entry closes the Back dialog and does not bounce")`: dirty; click; `strip()`; Back → dialog; spy `back`; Forward (await) → dialog gone, spy not called; restore; Back (await) → the dialog again. Catches: a Forward onto the stripped entry asking again or bouncing.
    - `it("after the skip link, Discard from Back walks past same-path entries to the page before")`: dirty; click "Name"; click "Skip" with `.click()` inside `act`, awaiting its `popstate` (F22) → `location.hash` `#main-content`; input → `history.length` + 1; Back (await) → dialog; spy `back`; Discard → `await waitFor(() => pathname === "/en/before")`; wait 50 ms; still `/en/before`; spy called 3 times. Catches: Discard leaving the user on the form.
  - `describe("traversals with the dialog open, reload prompt, release and scroll")`:
    - `it("Forward onto the marked entry closes the Back dialog and does not bounce")` (m1): dirty; click; Back → dialog; spy `back`; Forward (await) → dialog gone; spy not called. Catches: a stale Back dialog whose Discard would pop to the own entry and strand the user.
    - `it("Back while a link dialog is open keeps the first return-focus target")` (m1): a harness with "Navigate" (as in Task 2); click "Name"; focus "Navigate" and click it; wait for Keep Editing focus; Back (await); click Keep Editing → `await waitFor(() => expect(navigate).toHaveFocus())`. Catches: focus saved as the unmounting Keep Editing button.
    - `it("release takes the reload prompt away at once, before React re-renders")` (M1, DC12): `renderHook` dirty; inside one `act`: `void result.current.release()`, dispatch a cancelable `beforeunload`, record `defaultPrevented` → `false`. Catches: "Leave site?" during the save's navigation.
    - `it("a second release while the first is in flight returns the same promise and goes back once")` (m3): `renderHook` dirty; `act(() => onUserInput())`; spy `back`; inside one `act` call `release()` twice → the same promise; await the pop → spy called once. Catches: a double submit overshooting past the previous page.
    - `it("marks only the form's own entry manual, and leaves auto behind on release")` (m2, DC13): replace `history.scrollRestoration` with a recording accessor (`Object.defineProperty(window.history, "scrollRestoration", { configurable: true, get: () => modes.at(-1) ?? "auto", set: (m) => { modes.push(m); } })`, deleted at the end; jsdom has none, F22); dirty (the mount records `"auto"`); input → `modes` is `["auto", "manual", "auto"]`; release; await the pop → `["auto", "manual", "auto", "auto"]`. Catches: the reviewer's original version (every later page `manual`) and a `manual` entry left under `router.push`.
    - `it("mounting on an entry left manual sets it back to auto")` (re-check R-M1): the same recording accessor seeded with `modes = ["manual"]`; render clean → `modes.at(-1)` is `"auto"`. Catches: an own entry left `manual` by a reload or a dead `back()` being copied into every page pushed from it.
    - `it.each([{ name: "armed, Back then Discard", dirty: true }, { name: "clean, Back passes through", dirty: false }])("the guard's own Back leaves the own entry auto ($name)")` (re-check R-M1). This needs a **per-entry** accessor, not the recording one: `const entryModes = new Map<string, string>(); const entryKey = () => \`${window.location.href} ${JSON.stringify(window.history.state)}\`;` with `get: () => entryModes.get(entryKey()) ?? "auto"` and `set: (mode) => { entryModes.set(entryKey(), mode); }`. Read `const ownEntry = entryKey()` before render; render with `dirty`; click "Name" → `entryModes.get(ownEntry)` is `"manual"`; Back (await); armed: click Discard and await its `popstate`; clean: await the pass-through's `popstate`; then `pathname` is `/en/before` and `entryModes.get(ownEntry)` is `"auto"`. Catches: the clean pass-through or Discard leaving the own entry `manual` (a Forward or a new tab then rests on it). (The review's version, asserting that `"auto", "back"` were the last two things recorded, cannot fail in jsdom: the `"auto"` set right after the push is already the last value recorded before the guard's `back()`. Found by running it in the planning prototype; the per-entry accessor models what the browser does.)
- [ ] **Step 2: RED.** `CI=1 npm test -- run __tests__/hooks/use-unsaved-changes-guard.test.tsx 2>&1 | tee …/w2a2/t4-red.log`. Expected: every new test fails except the two guards; all earlier tests pass.
- [ ] **Step 3: Implement** the rest of D4 (the code block as written).
- [ ] **Step 4: GREEN.** Step 2's command (`t4-green.log`), `tsc`, lint, the whole suite (`t4-vitest-all.log`).
- [ ] **Required mutations** (each verified against the planning prototype):
  - In `pushGuardEntry`, `if (onGuardEntryRef.current) {` → `if (false) {` (always push) → "the next input re-marks the entry without a second push …" fails.
  - In `release`, pop only when `guardToken(window.history.state) === DOC_TOKEN` instead of `onGuardEntryRef.current` → "with the mark stripped and no input since, release still pops once" fails.
  - Delete the `if (!onGuardEntryRef.current) { returnToGuardEntry(); return; }` branch → "Forward onto a stripped entry …" fails.
  - Delete `discardWalkRef.current = 1;` → "after the skip link, Discard from Back walks …" fails.
  - Delete `onGuardEntryRef.current = false;` in the `here !== guardHrefRef.current` branch → the same test fails.
  - Delete `if (pendingRef.current?.kind === "back") showDialog(null);` → "Forward onto the marked entry closes the Back dialog …" fails.
  - In `ask`, drop the `if (pendingRef.current === null)` condition (always save focus) → "Back while a link dialog is open keeps the first return-focus target" fails.
  - Delete `if (releasedRef.current) return;` in `onBeforeUnload` → "release takes the reload prompt away at once …" fails.
  - Delete `if (releasingRef.current) return releasingRef.current;` → "a second release while the first is in flight …" fails.
  - Delete `window.history.scrollRestoration = "auto";` after the push → "marks only the form's own entry manual …" fails.
  - Delete the mount effect's first line (`window.history.scrollRestoration = "auto";`) → "mounting on an entry left manual sets it back to auto" and "marks only the form's own entry manual …" fail.
  - Delete the `scrollRestoration = "auto"` line before the clean pass-through's `back()` → the `clean, Back passes through` row fails.
  - Delete the `scrollRestoration = "auto"` line before Discard's `back()` → the `armed, Back then Discard` row fails.
- [ ] **Step 5: Commit** (after the checkpoint): `fix(game): keep the unsaved-changes guard working when Next rewrites the history entry`.

### Task 4G: W2a-2a-i ready gate (about 0 lines)

Every Task 1–4 test is a harness or unit test in jsdom; none renders `CreateGameForm` or any page (checked against the planning prototype: every Task 1–4 test there uses only its own harness; the create-form tests are Task 5's and land in W2a-2a-ii).

- [ ] **Step 1:** `npx tsc --noEmit` and `npm run lint` (`gate-static.log` in `w2a2/`). Both clean.
- [ ] **Step 2:** Whole Vitest: `CI=1 npm test -- run 2>&1 | tee …/w2a2/gate-vitest.log`. Record the totals (965 + this PR's tests).
- [ ] **Step 3:** `npm run build 2>&1 | tee …/w2a2/gate-build.log`. It must pass.
- [ ] **Step 4: The bare three-browser run, once.**
  - Command: `mkdir -p /tmp/claude-1000/s/469229652006/scratchpad && flock /tmp/claude-1000/s/469229652006/scratchpad/gradle-test.lock npx playwright test --reporter=list 2>&1 | tee …/w2a2/gate-playwright.log` (port 3000 check first; the `.next` rule if loads hang).
  - Expected: **no change in the Playwright count**: W2a-1's gate count, 142 per browser if `main` has not added specs since. This PR adds no spec and no page uses the hook, so the run checks only that nothing else moved (`messages/en.json` gained keys; the build changed).
  - Record passed, failed and flaky per browser. Known from W2a-1's gate: `game-media.spec.ts:255` flaky on WebKit and `settings-blocked.spec.ts:49` skipped. Infrastructure failures follow the Global Constraints rule. Any other failure is a bug to trace to Tasks 1–4 (there is no guarded page, so no failure here is R1).
- [ ] **Step 5: Scope checks** against `base=$(cat .superpowers/sdd/w2a/base-w2a2.txt)`:
  - `git diff --name-only $base` equals the W2a-2a-i File map (nothing under `.claudedoc/`, `.superpowers/` or `tests/`; no page, form or chrome component).
  - No added comments: `git diff $base -- '*.ts' '*.tsx' '*.mts' | grep -nE '^\+\s*(//|/\*|\*\s)|^\+.*\{/\*'` prints nothing.
  - No barrel files: `git diff --name-only --diff-filter=A $base | grep -E '(^|/)index\.tsx?$'` prints nothing.
  - No visible string outside `messages/en.json`: read every added JSX text node in `git diff $base -- 'src/**/*.tsx'`; there are none.
  - `git diff $base -- messages/en.json` adds only `game.discard` (D5).
  - `grep -rln "use-unsaved-changes-guard\|discard-changes-dialog" src` lists only the hook and the dialog themselves (no screen uses them yet).
  - `grep -n "GUARD_BROWSER_BACK = true" src/hooks/use-unsaved-changes-guard.tsx` finds it; `grep -rn "__pgGuard" src` finds only the hook.
- [ ] **Step 6: W2a-2a-i PR description outline.**
  - **Goal:** "Adds the building blocks of the unsaved-changes guard and the `useUnsavedChangesGuard` hook, tested in jsdom. **The hook is not used by any screen yet, so nothing changes for a user.**"
  - **What is in it:** `navigation-guard` (one active guard; `confirmNavigation`), `form-values` (`sameFormValues`), `DiscardChangesDialog` and its `game.discard` messages, and the hook: link and shared-chrome interception, the reload prompt, browser Back through one same-URL history entry marked with a per-document token, recovery when Next rewrites that entry, and `release` for a save.
  - **Verification:** Vitest totals; `tsc`, lint and build clean; the three-browser Playwright totals per browser, unchanged from `main`.
  - **Design departures, one line each:** DC1–DC9 and DC11–DC14 (DC6's H1 `tabIndex` and DC10 belong to W2a-2a-ii, where the page and the spec change), and "§21's single W2a-2 is shipped as W2a-2a-i, W2a-2a-ii and W2a-2b".
  - **Open owner questions:** none for this PR. The fallback question (R1) and the manual Chrome checks come with W2a-2a-ii, the first PR where the guard can be seen.
  - **Not in this pull request:**
    - W2a-2a-ii wires the guard into the create-game form (`/game`), adds the create form's tests and `create-form-guard.spec.ts` on three browser engines, and asks for the owner's manual checks;
    - W2a-2b makes "Back to Games", the navbar and mobile search, and Sign Out ask first, and gives `BackButton` an `href` form;
    - the "Not in any of the three" list at the top of this plan.
  - No `.claudedoc` links. The last line is `🤖 Generated with [Claude Code](https://claude.com/claude-code)`.

---

### Task 5: The create form uses the guard (about 295 lines; W2a-2a-ii)

After this task the create form at `/game` is guarded (links, browser Back, reload, close). "Back to Games", the search and Sign Out still bypass it until W2a-2b.

**Hand the implementer:** Global Constraints, D4's state table, D6, D7, the File map (W2a-2a-ii part), this task. State in the dispatch that the hook, the dialog, `navigation-guard`, `form-values` and `game.discard` already exist on `main` (merged in W2a-2a-i).

**Interfaces:**
- Consumes: Tasks 1–4, on `main`.
- Produces: the guarded `CreateGameForm`; `TypographyH1`'s `tabIndex`.

- [ ] **Step 0: Preconditions.**
  - W2a-2a-i is merged. `main` is checked out in the main worktree, not this one, so do not `git checkout main` here: run `git fetch origin`, confirm `git log --oneline -1 origin/main` is the W2a-2a-i merge, and that the main worktree's `main` has been pulled to it (`git rev-parse main` equals `git rev-parse origin/main`; if not, stop and ask the controller to pull it).
  - The W2a-2a-i branch's work is committed (`git status --short` clean outside `.claudedoc/`). Then `git checkout -b feat/0109-w2a2a-guard-on-create-form origin/main`.
  - `git rev-parse HEAD > .superpowers/sdd/w2a/base-w2a2a-ii.txt`; `mkdir -p .superpowers/sdd/w2a/w2a2a-ii`. From here until Task 7 the log folder is `w2a2a-ii/` and the diff base is `base-w2a2a-ii.txt`.
  - `ls src/hooks/use-unsaved-changes-guard.tsx src/components/game/discard-changes-dialog.tsx src/lib/navigation-guard.ts src/lib/form-values.ts` lists all four. Otherwise stop and report.
  - Record the whole Vitest count on this base (`CI=1 npm test -- run 2>&1 | tee …/w2a2a-ii/t5-base-vitest.log`); it is the baseline for Task 7.

- [ ] **Step 1: Write the failing tests** in `__tests__/components/game/create-game-form.test.tsx` (new).
  - Mocks:
    - `push` and an `order: string[]` via `vi.hoisted`;
    - `vi.mock("@/i18n/navigation", () => ({ useRouter: () => ({ push: (...args: unknown[]) => { order.push("push"); push(...args); } }) }))`;
    - `afterEach(() => vi.restoreAllMocks())` as well as the timers reset below;
    - `vi.mock("@/app/[locale]/game/actions", () => ({ createGame }))` with a hoisted `createGame = vi.fn()`;
    - `vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn() } }))`;
    - `vi.mock("@/components/location/location-autocomplete", …)` rendering two buttons: "Pick Austin", which calls `onSelect({ address: { city: "Austin", country: "US" }, displayName: "Austin" })`, and "Clear location", which calls `onClear()` (the props the form passes at `create-game-form.tsx:310-314`; type the object as `LocationValue` if `tsc` asks).
  - Render: `<NextIntlClientProvider locale="en" messages={messages} timeZone="America/New_York"><main><h1 tabIndex={-1}>Create Game</h1><CreateGameForm /></main></NextIntlClientProvider>`, with a `rerenderForm()` that re-renders the same tree. `beforeEach` pushes `/en/before` and `/en/game` (both `{ __NA: true }`) and resets the mocks and `order`; `afterEach(() => vi.useRealTimers())`.
  - Helpers: `isArmed()` as in Task 2. A radio is `screen.getByRole("radio", { name: /^Private/ })` (the label includes its description). The sport combobox's input has no accessible name: find it with `screen.getByPlaceholderText("Select a sport")` (`game.form.selectSport`). Open it with its trigger: the `button[aria-haspopup="listbox"]` in the same field, since `fireEvent.change` on the input does not open it. Then click `screen.getByRole("option", { name: "Baseball" })`. Submit with `screen.getByRole("button", { name: "Create Game" })`.
  - Tests:
    - `it("keeps the start date across re-renders")`: `vi.useFakeTimers({ toFake: ["Date"] })`, `vi.setSystemTime(new Date("2026-12-14T15:30:45.123-05:00"))`, render, read the date trigger's text (`getByRole("button", { name: /December 14, 2026/ })`), `setSystemTime(…15:42:10…)`, `rerenderForm()` → same text; `isArmed()` false. Catches: Adv N1 (inline defaults re-applied by `update`).
    - `it("is not armed on mount")` (`isArmed()` false; `history.length` unchanged). Catches: a pristine form asking on reload.
    - `it("arms after a choice changes and disarms when it changes back, across a re-render")`: click Private → armed; `rerenderForm()` → still armed; click Public → not armed; `rerenderForm()` → still not armed. Catches: `dirty` computed against a moving default, or by reference.
    - `it("a time changed and set back is clean")`: open the date popover (the date trigger, whose name starts with today's long date), find `document.querySelector('input[type="time"]')` in the portal, read its value first, `fireEvent.change` it to a different HH:mm → armed; change it back to the value read → not armed. Catches: D7's start-date row.
    - `it("a location picked and cleared is clean")`: "Pick Austin" → armed; "Clear location" → not armed.
    - `it("pushes the marked entry on the first click inside the form, including a portaled option")`: open the combobox, click "Baseball" → `typeof history.state.__pgGuard` is `"string"`, `history.length` + 1. Catches: the capture handlers not wired. (The combobox dispatches no native `change`; without `onClickCapture` nothing pushes. Verified in the planning prototype, so the mutation below is live.)
    - `it("Discard after Back pushes no entry and leaves")`: click Private; Back (as in Task 3) → dialog; spy `pushState`; Discard; await `popstate`; spy not called; `pathname` `/en/before`. Catches: the dialog rendered inside `<form>` (F11).
    - `it("a saved game releases the entry before it navigates")` (M3): `createGame.mockImplementation(async () => { order.push("createGame"); return { success: true, gameId: "77" }; })`; spy `history.back` with a call-through that records `"back"`; a `popstate` listener that records `"popstate"` (removed at the end); choose Baseball; submit; `await waitFor(() => expect(push).toHaveBeenCalledWith("/game/77"))`; `back` called once; `order` `toEqual(["createGame", "back", "popstate", "push"])`; `history.state.__pgGuard` is undefined. Catches: §11 item 5 (the guard entry left above the form, so Back from the game shows a submitted form), and a push that runs before the pop lands.
    - `it("a failed save stays armed on the marked entry and neither goes back nor pushes")` (m4): `createGame.mockResolvedValue({ success: false, message: "Nope" })`; spy `back`; choose Baseball; submit; wait for "Nope" on screen → `isArmed()` true, `typeof history.state.__pgGuard` is `"string"`, `back` and `push` not called. Catches: a `release` moved before the success check (a failed save would drop the guard and the entries with it on the next Back).
- [ ] **Step 2: RED.** `CI=1 npm test -- run __tests__/components/game/create-game-form.test.tsx 2>&1 | tee …/w2a2a-ii/t5-red.log`. Expected:
  - fail: "keeps the start date …", "arms after a choice changes …" (nothing arms), "a time changed …", "a location …", "pushes the marked entry …", "Discard after Back …" (no dialog), "a saved game releases …" (no `back`), "a failed save stays armed …" (nothing arms);
  - guard: "is not armed on mount".
- [ ] **Step 3: Implement** D6 and D7.
- [ ] **Step 4: GREEN.** Step 2's command plus `__tests__/hooks/use-unsaved-changes-guard.test.tsx` (`t5-green.log`), `tsc`, lint, the whole suite (`t5-vitest-all.log`). Then Playwright guard: `tests/pages/game-new.spec.ts` with `--project=chromium` under the lock (`t5-pw.log`); all pass.
  - A Task 5 test that fails because of the hook, the dialog, `navigation-guard`, `form-values` or the messages stops the task: report it with the log. Its fix goes in a hook-fix pull request, never here ("Defects found by a later pull request", Global Constraints). A fix in `create-game-form.tsx`, `typography.tsx` or the create page stays in this task.
- [ ] **Required mutations:**
  - `defaultValues: createDefaultValues()` instead of the state → "keeps the start date …" fails. ("arms after a choice changes …" is not named: the two `new Date()` calls usually land in the same millisecond, review m9.)
  - Move `{guard.dialog}` inside the `<form>` → "Discard after Back pushes no entry and leaves" fails.
  - Move `await guard.release();` after `router.push(…)` → "a saved game releases the entry …" fails.
  - Move `await guard.release();` above `if (result.success && result.gameId)` → "a failed save stays armed …" fails.
  - Compute `dirty` with `s.values !== defaults` → "arms after a choice changes and disarms …" fails.
  - Remove `onClickCapture` from the form → "pushes the marked entry on the first click …" fails.
- [ ] **Step 5: Commit** (after the checkpoint): `feat(game): ask before leaving a changed create-game form`.

### Task 6: The harness probe, then `create-form-guard.spec.ts` on three engines, and the R1 observation (about 340 lines; W2a-2a-ii)

**Hand the implementer:** Global Constraints, D4's state table and known limits, D9, the File map, this task.

**Interfaces:**
- Consumes: Task 5, running in the dev server.
- Produces: `tests/pages/create-form-guard.spec.ts` (W2a-2b's Task 8 adds three cases).

- [ ] **Step 0: The harness control probe** (review M5; not committed; decides the helpers before any guard case runs).
  - Create `tests/pages/zz-history-probe.spec.ts` with exactly:
    ```ts
    import { test, expect } from "../fixtures/test-fixtures";

    test("same-URL traversal resolves goBack and goForward", async ({ unauthenticatedPage: page }) => {
      await page.goto("/en/resource/about");
      await page.evaluate(() => window.history.pushState({ ...window.history.state, __NA: true, probe: 1 }, "", window.location.href));
      await page.goBack({ waitUntil: "commit", timeout: 10_000 });
      expect(await page.evaluate(() => window.history.state?.probe)).toBeUndefined();
      await page.goForward({ waitUntil: "commit", timeout: 10_000 });
      expect(await page.evaluate(() => window.history.state?.probe)).toBe(1);
    });
    ```
    (`/en/resource/about` renders without auth and makes no guarded change; `__NA` keeps Next from dispatching a restore on the push, F6.)
  - Run it under the lock on **Firefox and WebKit only**: `mkdir -p /tmp/claude-1000/s/469229652006/scratchpad && flock /tmp/claude-1000/s/469229652006/scratchpad/gradle-test.lock npx playwright test --project=firefox --project=webkit --retries=0 --workers=1 --reporter=list tests/pages/zz-history-probe.spec.ts 2>&1 | tee …/w2a2a-ii/t6-probe.log`. Never on Chromium (its helpers are fixed: `goBack`/`goForward`).
  - Read the result per engine:
    - passes → that engine uses `page.goBack`/`page.goForward` in the spec;
    - fails with a `goBack` or `goForward` timeout → that engine uses the scripted helpers (below) for every same-document step of the whole spec;
    - fails any other way (an infrastructure signature: re-run once; anything else) → stop and report.
  - Delete the probe file with `rm tests/pages/zz-history-probe.spec.ts`; `git status --short` must not list it.
  - Record the per-engine decision at the top of the task report. It is final for this task and for Task 8: **the implementer does not switch helpers later**, whatever the guard cases do.
- [ ] **Step 1: Write the spec** `tests/pages/create-form-guard.spec.ts`:
  - Imports:
    - `import { test, expect } from "../fixtures/test-fixtures";`
    - `import { http, HttpResponse } from "msw";`
    - `import { extractOperationField } from "../fixtures/graphql-handlers";`
    - `import type { Page } from "@playwright/test";`
  - `test.describe("Create form unsaved-changes guard", …)` with a `test.beforeEach(async ({ authenticatedPage }) => { … })` that adds the counters with `authenticatedPage.addInitScript(() => { … })`:
    ```ts
    const w = window as unknown as { __pgPops: number; __pgBacks: number; __pgNativeBack: () => void };
    w.__pgPops = 0;
    w.__pgBacks = 0;
    window.addEventListener("popstate", () => { w.__pgPops += 1; });
    const back = History.prototype.back;
    w.__pgNativeBack = back;
    History.prototype.back = function () { w.__pgBacks += 1; return back.call(this); };
    ```
    `__pgBacks` counts only `history.back()` calls made by page code (the guard's pass-through, Discard, `release`, the Discard walk). Playwright's `goBack` and the scripted helper (`__pgNativeBack`) are not counted. The counters start at 0 in every document, so after a reload they count from the reload.
  - Helpers (module level):
    - `openForm(page)`: `goto("/en/games")`, click `page.getByRole("link", { name: "Create Game" }).first()` (the navbar's, visible at 1280 px), `await expect(page).toHaveURL(/\/en\/game$/)`, `await expect(page.getByRole("heading", { level: 1, name: "Create Game" })).toBeVisible()`. Reaching the form by a link gives it a previous entry.
    - `changeForm(page)`: click `page.getByRole("radio", { name: /^Private/ })`; `await expect(…).toBeChecked()`.
    - `browserBack(page, browserName)` / `browserForward(page, browserName)`: on Chromium, and on any engine Step 0 cleared, `page.goBack({ waitUntil: "commit" })` / `page.goForward({ waitUntil: "commit" })`. On an engine Step 0 did not clear, `page.evaluate(() => (window as unknown as { __pgNativeBack: () => void }).__pgNativeBack.call(window.history))` / `page.evaluate(() => window.history.forward())`. The per-engine choice is a module-level constant written from Step 0's result (for example `const SCRIPTED = new Set<string>([])`), never a runtime fallback. Callers always follow a traversal with a web-first `expect` on the URL or the dialog.
    - `crossDocumentBack(page)`: always `page.goBack({ waitUntil: "load" })`, on every engine (case 11's Back from the reloaded document).
    - `counters(page)`: `page.evaluate(() => { const w = window as unknown as { __pgPops: number; __pgBacks: number }; return { pops: w.__pgPops, backs: w.__pgBacks }; })`.
    - `dialog(page)`: `page.getByRole("alertdialog", { name: "Discard this game?" })`.
  - Tests (each test opens the form itself; waits are web-first `expect`s or `expect.poll`; never `waitForTimeout`):
    1. `test("a link on a changed form asks; Keep Editing stays; Discard leaves")`:
       - `changeForm`, then click `page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Games" })`.
       - The dialog is visible and `getByRole("button", { name: "Keep Editing" })` is focused.
       - Click Keep Editing. The dialog is hidden; the URL is still `/en/game`; Private is still checked; `await expect.poll(() => page.evaluate(() => document.activeElement !== document.body)).toBe(true)` (focus returns after the exit animation, review m6).
       - Click "Games" again, then Discard. The URL is `/en/games`.
    2. `test("browser Back asks; after Keep Editing the next Back asks again; Discard leaves")`:
       - `changeForm`; `browserBack`. The dialog is visible; the URL is `/en/game`; `page.evaluate(() => history.scrollRestoration)` is `"manual"` (the form's own entry, DC13).
       - Keep Editing; `browserBack`. The dialog is visible again.
       - Discard. The URL is `/en/games`; `counters().backs` is 1; `history.scrollRestoration` is `"auto"`.
    3. `test("a pristine form leaves by Back without asking")`: `browserBack` → URL `/en/games`; the dialog never appeared (`toHaveCount(0)`); `backs` is 0.
    4. `test("a change undone leaves with one Back")`: click Private, then Public; `browserBack` → URL `/en/games`; dialog count 0; `backs` is 1.
    5. `test("Back, Forward, Forward on a clicked clean form does not bounce")`:
       - Click the already-checked Public radio. `browserBack`, wait for the URL `/en/games`. `browserForward`, wait for `/en/game`. `browserForward`.
       - `await expect.poll(async () => (await counters(page)).pops).toBe(4)`. Then `backs` is 1, the URL is `/en/game`, `page.evaluate(() => typeof history.state?.__pgGuard)` is `"string"`, and there is no dialog.
       - One more `browserBack` → URL `/en/games` with `backs` 2.
    6. `test("Escape keeps editing and the next Back still asks")`: `changeForm`; `browserBack`; the dialog shows; `page.keyboard.press("Escape")`; the dialog is hidden; Private is still checked; `browserBack`; the dialog shows; Discard → `/en/games`. This proves that Escape means Keep Editing and re-pushes the entry. It says nothing about Chromium's intervention (F23, DC10); that is the manual check.
    7. `test("closing a changed form raises the browser's prompt, and staying keeps the values")`:
       - `changeForm`.
       - `const prompt = page.waitForEvent("dialog")`, then `await page.close({ runBeforeUnload: true })`.
       - `const d = await prompt`; `expect(d.type()).toBe("beforeunload")`; `await d.dismiss()`.
       - `expect(page.isClosed()).toBe(false)`; Private is still checked.

       A second, pristine-form variant in the same test is not used: without a prompt, `close` really closes the page.
    8. `test("after a save, Back shows an empty form and one more Back leaves")` (with `msw`):
       - Before `openForm`, register the MSW override shown below.
       - Choose Baseball: click the sport combobox's trigger (`page.locator("form").locator("button[aria-haspopup='listbox']").first()`), then `page.getByRole("option", { name: "Baseball" })`.
       - Click `page.locator("form").getByRole("button", { name: "Create Game" })`. The URL becomes `/en/game/game-1`.
       - On `/en/game/game-1`, `history.scrollRestoration` is `"auto"` (DC13: no `manual` left under `router.push`).
       - `browserBack` → URL `/en/game`. The sport input (`getByPlaceholder("Select a sport")`) has value `""`. `history.state?.__pgGuard` is undefined. There is no dialog.
       - `browserBack` → URL `/en/games`. `backs` is 1 (the `release`), and still no dialog.

       The save's server action revalidates (`revalidatePath`), so Next strips the mark during the save too (F20); `release` pops on the ref (DC11), and this case proves it on three engines.

       The MSW override:
       ```ts
       msw.use(http.post("*/graphql", async ({ request }) => {
         const body = (await request.clone().json()) as { query: string };
         if (extractOperationField(body.query) !== "createGame") return undefined;
         return HttpResponse.json({ data: { createGame: { __typename: "CreateGameResponse", game: { id: "game-1", sportType: "BASEBALL", metadata: null, gameStatus: "SCHEDULED", startDate: "2026-12-14T15:30:00Z" } } } });
       }));
       ```
       `clone()` is needed because the default handler reads the body next; returning `undefined` falls through (pattern: `tests/pages/chat.spec.ts`). The `game` page for `game-1` is served by the default `mockGameDetailResponse()`.
    9. `test("after the navbar's Create Game link on the form, Back still asks and Discard leaves")` (B1, F20):
       - `changeForm`. Click `page.getByRole("link", { name: "Create Game" }).first()` (same URL: not intercepted, DC2). The URL is still `/en/game`; there is no dialog.
       - `await expect.poll(() => page.evaluate(() => history.state?.__pgGuard)).toBeUndefined()` (Next has rewritten the entry; this assertion is what makes the case exercise B1).
       - Click `page.getByRole("radio", { name: /^Protected/ })`; `browserBack` → the dialog; the URL is `/en/game`.
       - Discard → URL `/en/games`; no dialog. (No `backs` count: whether Next remounts the form on a same-URL navigation changes it from 1 to 2, and both are right.)
    10. `test("after the skip link, Back still asks and Discard walks to the page before")` (B1, F22):
        - `changeForm`. `page.getByRole("link", { name: "Skip to main content" }).focus()`, then `page.keyboard.press("Enter")`. The URL is `/en/game#main-content`.
        - Click `page.getByRole("radio", { name: /^Protected/ })`; `browserBack` → the dialog.
        - Discard → URL `/en/games`; `counters().backs` is 3 (Discard and two walk steps); no dialog.
    11. `test("reload on a changed form prompts; after it, Back shows the form once and the next Back leaves")` (M1, F21):
        - `const seen: string[] = []; page.on("dialog", (d) => { seen.push(d.type()); void d.accept(); });`
        - `changeForm`; `await page.reload()`. `seen` is `["beforeunload"]`. The URL is `/en/game`; Public is checked (the entries are gone: no drafts until W2a-16); `typeof history.state?.__pgGuard` is `"string"` (the old document's token).
        - `crossDocumentBack` → URL `/en/game`; Public checked; no alertdialog; `seen` still has one entry.
        - `crossDocumentBack` → URL `/en/games`.
    12. `test("click, reload, change and save lands on the game with no prompt")` (M1, DC12):
        - Register the MSW override from case 8 and the `seen` dialog recorder from case 11.
        - `openForm`; click the already-checked Public radio (a clean click: pushes the guard entry, no prompt). `await page.reload()`; `seen` is `[]`.
        - Choose Baseball (as in case 8); submit. The URL becomes `/en/game/game-1`; `seen` is `[]`; no alertdialog; `counters().backs` is 1 (the `release`, counted from the reload).
  - **Browser-history cases** for D9: 2, 4, 5, 6, 8, 9, 10, 11 and 12.
  - Engine notes, kept out of the spec (it has no comments):
    - no wheel scrolling;
    - no avatar or image assertions;
    - all text assertions are on names and URLs;
    - `page.close({ runBeforeUnload: true })` needs a user activation on Chromium, which `changeForm`'s click gives.
- [ ] **Step 2: Run** on all three engines: `mkdir -p /tmp/claude-1000/s/469229652006/scratchpad && flock /tmp/claude-1000/s/469229652006/scratchpad/gradle-test.lock npx playwright test --reporter=list tests/pages/create-form-guard.spec.ts 2>&1 | tee …/w2a2a-ii/t6-pw.log` (no `--project`, so chromium, firefox and webkit; port 3000 check first). Expected: 36 passed (12 per engine), 0 flaky.
- [ ] **Step 3: R1 repeat run.** `mkdir -p … && flock … npx playwright test --reporter=list --repeat-each=5 --retries=0 --workers=2 tests/pages/create-form-guard.spec.ts 2>&1 | tee …/w2a2a-ii/t6-pw-repeat.log`. Expected: 180 passed. Two workers, not the local default of four: the `testProxy` drops connections under concurrency (`playwright.config.ts:9-14`), and this run must not turn proxy resets into R1 reports.
- [ ] **Step 4: Decide by D9.** No other outcome is open to the implementer.
  - Everything passes: continue.
  - A failure with the infrastructure signature (Global Constraints): re-run exactly those tests once with `--workers=1 --retries=0` under the lock (`t6-pw-rerun.log`). Passing → recorded, continue. Failing again → treat as below.
  - Any other failure or flake of a browser-history case (2, 4, 5, 6, 8, 9, 10, 11, 12) on any engine: **R1. Stop and report to the controller**: the engine, the case, the failing assertion, the D9 symptom it matches (or "none of these"), and the log path. Do not fix, retry, re-word or skip the case, do not change the helpers chosen in Step 0, and do not change `GUARD_BROWSER_BACK`. The controller takes it to the owner.
  - A failure in cases 1, 3 or 7 stops the task: report it with the log. If the fix is in `create-game-form.tsx`, `typography.tsx` or the create page, the controller dispatches it in this pull request and re-runs this task. If it is in the hook, the dialog, `navigation-guard`, `form-values` or the messages, it goes in its own hook-fix pull request cut from `main`; after the owner merges it, `main` is merged into this branch and this task is re-run ("Defects found by a later pull request", Global Constraints). A browser-history case never takes this route: it is R1 (above).
- [ ] **Required mutations** (run with `--project=chromium` on the named case only):
  - In the hook, push without `__pgGuard: DOC_TOKEN` → case 5 fails, on the `typeof __pgGuard` assertion and on the final Back (the remounted form has no `guardHrefRef`, so it does not bounce; the dead press is the failure, review m9).
  - In `create-game-form.tsx`, remove `await guard.release();` → case 8 fails (Back from the game lands on the guard entry and asks, or needs two presses).
  - In the hook, delete the `beforeunload` listener → cases 7 and 11 fail (no dialog event).
  - In the hook, delete `discardWalkRef.current = 1;` → case 10 fails (Discard stops on `/en/game`).
  - The token's mutations stay in Vitest (Task 3): under a presence check, case 12's `release` would start a cross-document Back racing a timed-out `router.push`, and which one wins is not predictable, so it is not a reliable Playwright mutation.
- [ ] **Step 5: Commit** (after the checkpoint): `test(game): prove the create form's unsaved-changes guard on three engines`.

### Task 7: W2a-2a-ii ready gate (about 0 lines)

- [ ] **Step 1:** `npx tsc --noEmit` and `npm run lint` (`gate-static.log` in `w2a2a-ii/`). Both clean.
- [ ] **Step 2:** Whole Vitest: `CI=1 npm test -- run 2>&1 | tee …/w2a2a-ii/gate-vitest.log`. Record the totals (Task 5 Step 0's baseline + this PR's tests).
- [ ] **Step 3:** `npm run build 2>&1 | tee …/w2a2a-ii/gate-build.log`. It must pass.
- [ ] **Step 4: The bare three-browser run, once.**
  - Command: `mkdir -p /tmp/claude-1000/s/469229652006/scratchpad && flock /tmp/claude-1000/s/469229652006/scratchpad/gradle-test.lock npx playwright test --reporter=list 2>&1 | tee …/w2a2a-ii/gate-playwright.log` (port 3000 check first; the `.next` rule if loads hang).
  - Expected: gate 4G's count plus **12 per browser** (142 + 12 = 154 per browser if `main` has not added specs since).
  - Record passed, failed and flaky per browser. Known from W2a-1's gate: `game-media.spec.ts:255` flaky on WebKit and `settings-blocked.spec.ts:49` skipped. Infrastructure failures follow the Global Constraints rule. A failure or flake in a browser-history case of `create-form-guard.spec.ts` goes through D9 (R1: stop and report to the owner). Any other failure stops the gate and follows "Defects found by a later pull request" (Global Constraints): a fix in this pull request's own files goes back to the task that owns it, a fix in the hook, dialog, `navigation-guard`, `form-values` or messages goes in a hook-fix pull request and `main` is merged in afterwards; then one more bare run.
- [ ] **Step 5: Scope checks.** If `main` was merged into this branch after a hook-fix pull request, first move the base to the merged `main`: `git merge-base HEAD origin/main > .superpowers/sdd/w2a/base-w2a2a-ii.txt` (so the hook fix is not counted as this pull request's change). Then check against `base=$(cat .superpowers/sdd/w2a/base-w2a2a-ii.txt)`:
  - `git diff --name-only $base` equals the W2a-2a-ii File map (nothing under `.claudedoc/` or `.superpowers/`; no hook, dialog, `navigation-guard`, `form-values` or `messages/en.json` change; no `back-button`, `navbar-search`, `mobile-search-overlay` or `user-avatar-menu` file; no `zz-history-probe.spec.ts`).
  - No added comments: `git diff $base -- '*.ts' '*.tsx' '*.mts' | grep -nE '^\+\s*(//|/\*|\*\s)|^\+.*\{/\*'` prints nothing.
  - No barrel files: `git diff --name-only --diff-filter=A $base | grep -E '(^|/)index\.tsx?$'` prints nothing.
  - No visible string outside `messages/en.json`: read every added JSX text node in `git diff $base -- 'src/**/*.tsx'`; there are none.
  - `grep -n "GUARD_BROWSER_BACK = true" src/hooks/use-unsaved-changes-guard.tsx` finds it (the fallback was not taken).
- [ ] **Step 6: W2a-2a-ii PR description outline.** This is the first pull request in which a user can see the guard, so it carries the manual checks, the R1 question and the "Known until W2a-2b" list.
  - **At the very top, a request to the owner (review M2):** "Please run two checks in a real Chrome window (not Playwright; Playwright cannot see Chrome's history intervention): (1) open Create Game from the games list, type in a field or pick a choice, press the browser's toolbar Back button: expect 'Discard this game?'. (2) Then press Escape, then the toolbar Back button again: expect the dialog again. Merging does not wait for this. If either check leaves the page without the dialog, please say so here: that is the R1 case, and it comes with the fallback question below."
  - **Goal:** the W2a-2a-ii goal and its bullets at the top of this plan. Say that the hook itself arrived in W2a-2a-i (link it by PR number) and this PR wires it into the create form.
  - **Verification:**
    - Vitest totals; `tsc`, lint and build clean;
    - the three-browser Playwright totals per browser;
    - the Step 0 probe result per engine (Firefox, WebKit) and which helper each engine uses;
    - the R1 repeat run (`create-form-guard.spec.ts`, 5 repeats, no retries, two workers, three engines: the count), plus any infrastructure re-runs and their result.
  - **Behaviour changes:**
    - the create form asks "Discard this game?" before in-app links and the browser's Back;
    - the browser prompts on reload and close of a changed form;
    - a changed-then-undone form leaves without asking;
    - Back after saving shows an empty form; a reloaded form still saves without a prompt;
    - the create page's H1 can take focus (`tabIndex={-1}`, no tab stop).
  - **Known until W2a-2b:** the list under W2a-2a-ii at the top of this plan (Sign Out, "Back to Games" without a same-site referrer, the navbar search's Enter and recent searches, the mobile overlay's Enter; `confirmNavigation` has no caller).
  - **Known limits (not fixed), written out for the user:** every item of D4's "Known limits" list, including the two added at re-check:
    - after a reload, Discard from Back lands on the old, empty copy of the form rather than the page before it; one more Back leaves;
    - in a tab opened straight onto the form, Discard after Back stays on the form, and a later Forward is sent back to the same (already released) form; nothing is lost;

    and a guarded link still runs the link's own `onClick` (review m12): clicking a navbar search result on a changed form records a recent search even if the user then chooses Keep Editing (F8).
  - **Design departures, one line each:** DC6 (the create page's H1 gets `tabIndex={-1}` through `TypographyH1`) and DC10 (the spec's Escape and close cases); the hook's departures were listed in W2a-2a-i. Then "§21's single W2a-2 is shipped as W2a-2a-i, W2a-2a-ii and W2a-2b".
  - **Open owner questions that touch this PR:**
    - the manual check above, and §22's note on the Back guard: the fallback needs the owner's approval if R1 is ever seen. State whether it was seen in the automated runs; it should not have been, if the PR is up;
    - whether the `tabIndex={-1}` H1 should hide its focus outline after Keep Editing falls back to it (review m8; cosmetic);
    - no §22 product question (Q1–Q8) is about this PR;
    - §23 risk 1 (a Next, engine or TanStack upgrade could break the guard) is pinned by this PR's tests, including Next's entry rewrite (F20); say so.
  - **Found, not fixed:** the items of this plan's "Could not be determined" section that are still open after the run, written out in the PR text.
  - **Not in this PR:** everything in W2a-2b, and the "Not in any of the three" list at the top, including `sm:shrink-0` on the hero's "Played" span with its 640px test (W2a-3).
  - No `.claudedoc` links. The last line is `🤖 Generated with [Claude Code](https://claude.com/claude-code)`.

---

### Task 8: "Back to Games", the search and Sign Out ask first (about 390 lines; W2a-2b)

**Hand the implementer:** Global Constraints, D1, D8, the File map (W2a-2b part), this task. State in the dispatch that `create-form-guard.spec.ts`, the hook and `navigation-guard` already exist on `main` (merged in W2a-2a-i and W2a-2a-ii), and give the Step 0 helper choice recorded in W2a-2a-ii's Task 6 report.

**Interfaces:**
- Consumes: `confirmNavigation` and `registerNavigationGuard` (Task 1), the guarded create form (Task 5), the spec and its helpers (Task 6), all on `main`.
- Produces: `BackButton`'s `href` prop; guarded `BackButton`, `NavbarSearch`, `MobileSearchOverlay` and Sign Out.

- [ ] **Step 0: Preconditions.**
  - W2a-2a-ii is merged. `main` is checked out in the main worktree, not this one, so do not `git checkout main` here: run `git fetch origin`, confirm `git log --oneline -1 origin/main` is the W2a-2a-ii merge, and that the main worktree's `main` has been pulled to it (`git rev-parse main` equals `git rev-parse origin/main`; if not, stop and ask the controller to pull it).
  - The W2a-2a-ii branch's work is committed (`git status --short` clean outside `.claudedoc/`). Then `git checkout -b feat/0109-w2a2b-guard-back-button-and-search origin/main`.
  - `git rev-parse HEAD > .superpowers/sdd/w2a/base-w2a2b.txt`; `mkdir -p .superpowers/sdd/w2a/w2a2b`. From here on the log folder is `w2a2b/` and the diff base is `base-w2a2b.txt`.
  - `git status --short` shows nothing outside `.claudedoc/`; `ls tests/pages/create-form-guard.spec.ts src/hooks/use-unsaved-changes-guard.tsx src/lib/navigation-guard.ts` lists all three. Otherwise stop and report.
  - Record the whole Vitest count on this base (`CI=1 npm test -- run 2>&1 | tee …/w2a2b/t8-base-vitest.log`); it is the baseline for Task 9.
- [ ] **Step 1: Write the failing tests.**
  - Shared approach: register a spy guard with `registerNavigationGuard(guard)` from `@/lib/navigation-guard` and unregister it in `afterEach`. "Goes through the guard" means: `guard` called once, the router not called; then calling `guard.mock.calls[0][0]()` calls the router with the expected argument. "Without a guard" means the router is called at once.
  - `__tests__/components/game/back-button.test.tsx`. Mock `@/i18n/navigation` as `{ useRouter: () => ({ back, push }), Link: ({ children, href, ...props }) => <a href={href} {...props}>{children}</a> }` (the pattern in `__tests__/components/playground/navbar.test.tsx`). Set the referrer with `Object.defineProperty(document, "referrer", { value: …, configurable: true })`.
    - `it("with href renders a link with the label and a hidden arrow")`: `<BackButton label="Back to Create Game" href="/game" />` → `getByRole("link", { name: "Back to Create Game" })` has `href="/game"`; `queryByRole("button")` is null; its `svg` has `aria-hidden="true"`. Catches: GL M2 (a button where a link belongs).
    - `it("without href goes back when the referrer is this site")` and `it("without href pushes /games when the referrer is elsewhere")`: no guard; click → `back` once / `push("/games")`. Guards (today's behaviour).
    - `it("without href goes through the guard first")`: referrer elsewhere; guard registered; click → guard called, `push` not; run `go` → `push("/games")`. Catches: Adv M4.
  - `__tests__/components/search/navbar-search.test.tsx`. Mocks:
    - `@/i18n/navigation` as above, with `push`;
    - `@/hooks/use-recent-searches` → `{ recentSearches: ["tennis"], addSearch: vi.fn(), removeSearch: vi.fn(), clearSearches: vi.fn() }`;
    - `@/hooks/use-search-results` → `({ inputValue }) => ({ debouncedValue: inputValue.trim(), results: inputValue.trim() ? [edge] : [], error: null, isPending: false, retry: vi.fn() })`, with `edge = { cursor: "c1", node: { id: "u1", username: "founduser", displayName: "Found User" } as UserSearchNode }`;
    - `@/components/search/user-search-result` → `UserSearchResult: () => null`.

    Real next-intl with `messages/en.json`. The input is `getByPlaceholderText("Search users...")`.
    - `it("Enter with a query goes through the guard")`: change to `"found"`, `keyDown` Enter → through the guard → `push("/search?q=found")`. Catches: Adv M4 on the navbar search.
    - `it("Enter on a highlighted result goes through the guard")`: change to `"found"`, ArrowDown, Enter → `push("/user/founduser")` via the guard.
    - `it("a recent search goes through the guard")`: `fireEvent.focus(input)`; click `await findByRole("button", { name: "tennis" })` → `push("/search?q=tennis")` via the guard.
    - `it("without a guard Enter pushes at once")`. Guard.
  - `__tests__/components/search/mobile-search-overlay.test.tsx`. Same mocks; render `<MobileSearchOverlay open onOpenChange={onOpenChange} />`. Its input is `getByPlaceholderText("Search users...")`.
    - `it("Enter goes through the guard and still closes the overlay")`: change to `"found"`, Enter → guard called, `push` not, `onOpenChange` called with `false`; run `go` → `push("/search?q=found")`.
    - `it("without a guard Enter pushes at once")`. Guard.
  - `__tests__/components/playground/user-avatar-menu.test.tsx` (new; no test exists for the menu today, F24). Mocks: `vi.mock("@/components/auth/actions", () => ({ getKeycloakLogoutUrl }))` with a hoisted `getKeycloakLogoutUrl = vi.fn(async () => "https://sso.example/logout")`; `@/i18n/navigation` with the `Link` stub above. Render `<UserAvatarMenu user={…} />` (the props `navbar.tsx` passes; a user with a `name`, `username` and no picture) inside `NextIntlClientProvider` with `messages/en.json`. Open the menu with `fireEvent.click(<the button that wraps [data-slot="avatar"]>)`, then `await findByRole("menuitem", { name: "Sign Out" })` (verified in the planning prototype). Leave `window.location.href` alone: assert on `getKeycloakLogoutUrl` only.
    - `it("Sign Out without a guard signs out at once")`: click Sign Out → `await waitFor(() => expect(getKeycloakLogoutUrl).toHaveBeenCalledTimes(1))`. Guard (today's behaviour).
    - `it("Sign Out goes through the guard first")`: guard registered; click Sign Out → guard called once, `getKeycloakLogoutUrl` not called; run `guard.mock.calls[0][0]()` → called once. Catches: review M4 (signed out before the user could choose).
  - `tests/pages/create-form-guard.spec.ts`, three more cases (13–15), using the existing helpers:
    13. `test("Back to Games asks; Discard goes to the games list")`: `openForm`; `changeForm`; click `getByRole("button", { name: /back to games/i })` → dialog; Discard → URL `/en/games` (the referrer is empty, so the button pushes).
    14. `test("the navbar search asks; Discard runs the search")`: `openForm`; `changeForm`; `getByPlaceholder("Search users...")` fill `"found"`, press Enter → dialog; Discard → URL `/en/search?q=found` and `getByText("Found User")` visible. The single match also proves the search popover did not reopen over the page (DC6).
    15. `test("Sign Out asks; Keep Editing stays signed in on the form")`: `openForm`; `changeForm`; click `page.locator("button:has([data-slot='avatar'])")`, then `page.getByRole("menuitem", { name: "Sign Out" })` → dialog. Keep Editing → dialog hidden; URL `/en/game`; Private checked. `page.reload()` with a dialog handler that accepts the `beforeunload` prompt → the URL is still `/en/game` and the "Create Game" H1 is visible (the session was not ended: `/game` redirects to `/` without one). Discard is not exercised here: it leaves for the Keycloak logout URL, which the test server does not serve; the unit test covers it.
- [ ] **Step 2: RED.**
  - Vitest on the four new files (`t8-red.log`):
    - fail: the `href` test and the four guard tests (Back button, navbar Enter, overlay, Sign Out), plus the highlighted-result and recent-search tests;
    - guards: the referrer tests and the three "without a guard" tests.
  - Playwright on the spec with `--project=chromium` (`t8-pw-red.log`): cases 13–15 fail (no dialog).
- [ ] **Step 3: Implement** D8.
- [ ] **Step 4: GREEN.**
  - Vitest on the four files (`t8-green.log`), then `tsc`, lint, and the whole suite (`t8-vitest-all.log`).
  - The spec on all three engines (`t8-pw.log`): 45 passed (15 per engine).
  - `tests/pages/game-new.spec.ts`, `tests/pages/search.spec.ts`, `tests/pages/game-detail.spec.ts` and every spec that opens the avatar menu (`grep -ln "Sign Out\|data-slot='avatar'\|data-slot=\"avatar\"" tests/`) with `--project=chromium` (`t8-pw-guard.log`). These guard `BackButton`'s two callers, the search pages and the menu.
  - Cases 13–15 are not browser-history cases: a failure in them stops the task and is reported with the log. A fix in `back-button.tsx`, the two search components, `user-avatar-menu.tsx` or this task's tests stays in this pull request; a fix in the hook, the dialog, `navigation-guard`, `form-values` or the messages goes in its own hook-fix pull request, then `main` is merged into this branch and the task re-run ("Defects found by a later pull request", Global Constraints).
  - A failure in a browser-history case (2, 4, 5, 6, 8, 9, 10, 11, 12) here is R1, as in Task 6 (D9): stop and report to the owner. A failure in cases 1, 3 or 7 follows Task 6 Step 4's routing.
- [ ] **Required mutations:**
  - Unwrap the Enter `router.push` in `navbar-search.tsx` → "Enter with a query goes through the guard" fails.
  - Unwrap `BackButton`'s `go` → "without href goes through the guard first" fails.
  - Unwrap the overlay's push → its guard test fails.
  - Render the `href` branch as a `<button>` → "with href renders a link …" fails.
  - Restore `onClick={handleSignOut}` on the Sign Out item → "Sign Out goes through the guard first" fails, and spec case 15 fails on Chromium (no dialog).
- [ ] **Step 5: Commit** (after the checkpoint): `feat(game): make Back to Games, the search and Sign Out ask before leaving a changed form`.

### Task 9: W2a-2b ready gate (about 0 lines)

- [ ] **Step 1:** `npx tsc --noEmit` and `npm run lint` (`gate-static.log` in `w2a2b/`). Both clean.
- [ ] **Step 2:** Whole Vitest: `CI=1 npm test -- run 2>&1 | tee …/w2a2b/gate-vitest.log`. Record the totals (Task 8 Step 0's baseline + this PR's tests).
- [ ] **Step 3:** `npm run build 2>&1 | tee …/w2a2b/gate-build.log`. It must pass.
- [ ] **Step 4: The bare three-browser run, once.**
  - Command: `mkdir -p /tmp/claude-1000/s/469229652006/scratchpad && flock /tmp/claude-1000/s/469229652006/scratchpad/gradle-test.lock npx playwright test --reporter=list 2>&1 | tee …/w2a2b/gate-playwright.log` (port 3000 check first; the `.next` rule if loads hang).
  - Expected: Task 7's (W2a-2a-ii's) gate count plus **3 per browser** (154 + 3 = 157 per browser if `main` has not added specs since).
  - Record passed, failed and flaky per browser, as in Task 7. Infrastructure failures follow the Global Constraints rule; a failure or flake in a browser-history case (1–12 numbering) goes through D9 (R1: stop and report to the owner). Any other failure stops the gate and follows "Defects found by a later pull request" (Global Constraints): a fix in this pull request's own files goes back to Task 8, a fix in the hook, dialog, `navigation-guard`, `form-values` or messages goes in a hook-fix pull request and `main` is merged in afterwards (never a rebase of the pushed branch); then one more bare run.
- [ ] **Step 5: Scope checks.** If `main` was merged into this branch after a hook-fix pull request, first move the base to the merged `main`: `git merge-base HEAD origin/main > .superpowers/sdd/w2a/base-w2a2b.txt`. Then check against `base=$(cat .superpowers/sdd/w2a/base-w2a2b.txt)`:
  - `git diff --name-only $base` equals the W2a-2b File map (nothing under `.claudedoc/` or `.superpowers/`; no hook, dialog or create-form file).
  - No added comments, no barrel files, no visible string outside `messages/en.json`: the three checks from Task 7 Step 5 with this base.
  - `git diff $base -- messages/en.json` prints nothing.
  - `grep -rn "router.push" src/components/search/navbar-search.tsx src/components/search/mobile-search-overlay.tsx src/components/game/back-button.tsx`: every hit is inside `confirmNavigation(() => …)`.
  - `grep -n "handleSignOut" src/components/playground/user-avatar-menu.tsx`: the only call is inside `confirmNavigation(() => void handleSignOut())`.
- [ ] **Step 6: W2a-2b PR description outline.**
  - **Goal:** the W2a-2b goal at the top of this plan.
  - **Verification:** Vitest totals; `tsc`, lint and build clean; the three-browser Playwright totals per browser; `create-form-guard.spec.ts` on three engines (45).
  - **Behaviour changes:**
    - on a changed create form, "Back to Games", the navbar search (Enter, a highlighted result, a recent search), the mobile overlay's Enter and Sign Out ask "Discard this game?" first;
    - Keep Editing after Sign Out keeps the user signed in with the entries intact; before this PR the browser's "Leave site?" came after the session had already ended (DC15);
    - `BackButton` has an `href` form (unused until W2a-14).
  - **Design departures, one line each:** DC15, and "§21's single W2a-2 is shipped as W2a-2a-i, W2a-2a-ii and W2a-2b".
  - **Open owner questions:** none new; repeat the outcome of the manual Chrome checks asked for in W2a-2a-ii, if the owner has given it.
  - **Not in this PR:** the "Not in any of the three" list at the top.
  - No `.claudedoc` links. The last line is `🤖 Generated with [Claude Code](https://claude.com/claude-code)`.

---

## Could not be determined from the code

1. **Whether `page.goBack()` / `goForward()` resolve on a same-URL traversal on Firefox and WebKit.** Not runnable while planning. It is no longer left to the implementer: Task 6 Step 0's probe settles it per engine before any guard case runs (D9).
2. **Whether Chromium's intervention skips the guard entry, after a click or after Escape.** Escape is not a user activation, so the entry re-pushed after Escape is the likeliest to be skipped; whether Chromium keeps the earlier click's activation is not in code I can read. No automated test can tell (F23). Only the owner's manual check can (W2a-2a-ii PR, top).
3. **Whether every engine fires `popstate` on a fragment navigation.** The HTML spec and jsdom do (F22); spec case 10 proves it on the three engines. If one does not, case 10 fails and that is a stop-and-report (D9), not grounds for a `hashchange` mechanism.
4. **Whether per-entry scroll modes behave as the spec says in all three engines** (DC13). Checked only by spec cases 2 and 8 reading `history.scrollRestoration`; no case measures a scroll offset.
5. **The test counts on the day.** Vitest 965 and Playwright 142 per browser are W2a-1's numbers; `main` may have moved. Each gate states its expected count relative to the count it finds.
6. **The `popstate` / `HistoryUpdater` race.** The URL update and `popstate` happen in one task; I traced it as benign. It is covered only indirectly by the spec.
7. **Whether a same-URL navigation remounts the form.** It does not matter for the guard (spec case 9 accepts both), but it decides whether the entries survive the navbar's "Create Game" click on the form. Not checked; outside this PR.

## Changes after review

One row per finding of `plan-W2a-2-review.md`.

| Finding | Ruling | What changed, and where |
|---|---|---|
| B1 (Next strips `__pgGuard`) | accepted with the reviewer's fix | Verified all three triggers in the installed source (F20, F22). D4: `onGuardEntryRef` tracks position; `pushGuardEntry` re-marks with `replaceState`; `release` pops on the ref; Discard from Back walks past same-path entries (limit 10). DC5 revised, DC11 added. Task 4 adds five jsdom tests (each failing without its piece, with the killing mutations listed); spec cases 9 and 10 (Task 6). Prototype: 37 tests green; the walk cannot overshoot (it stops at the first other path, and a cross-document entry ends the document). No R1 stop was needed. |
| M1 (reload) | accepted | DC12: `__pgGuard` holds `DOC_TOKEN`; `onBeforeUnload` returns early once released. F21. What the user sees (reload on a changed form; reload, then Back; reload, change, save) is stated in Review Focus 7 and proven by Playwright with a real reload. Vitest: Task 3 (token, two tests, killed by presence-check mutations in the mount effect and in `popstate`) and Task 4 (prompt early return, killed by removing it). Playwright with a real reload: spec cases 11 and 12. The reviewer's "clear a foreign mark on mount" was not built (see disputes in the final report: redundant with the token compare, and it masked the `popstate` token mutation). |
| M2 (intervention not observable) | accepted | F23. Removed every claim that a Playwright case proves the user-gesture rule (DC10 revised, D4 "Why the push happens only in `onUserInput`", D9, Review Focus 2, Global Constraints engine traps). D9 and Task 7 Step 6: two manual checks in a real Chrome window at the top of the W2a-2a-ii PR (the first where the guard can be seen); the build does not wait; a failed check is R1. The design's reason for pushing only on input is kept. |
| M3 (dead mutations) | accepted | Task 1: `initialFocus={false}` replaces "remove `initialFocus`" (verified: removing it fails nothing). Task 3: "resolve before the pop" becomes `done()` right after `back()`, and the order test records `popstate` and expects `back`, `popstate`, `push`; Task 5's save test expects `createGame`, `back`, `popstate`, `push`. |
| M4 (sign-out) | accepted | W2a-2b wraps Sign Out in `confirmNavigation` (D8, DC15, F24), with `user-avatar-menu.test.tsx` (two tests) and spec case 15 (Task 8). W2a-2a-ii's "Known until W2a-2b" lists Sign Out, "Back to Games" and the search. |
| M5 (R1 rule loophole, infrastructure) | accepted | Task 6 Step 0: an exact control probe on Firefox and WebKit only, decided before any guard case; no mid-run discretion (D9). Global Constraints: the infrastructure signature and its one re-run under the lock with `--workers=1`. Any other browser-history failure is R1. The 5× run uses `--workers=2`. |
| M6 (two PRs), then the size ruling (three PRs) | accepted | First revision: two PRs. Second revision, on the coordinator's size ruling (≈ 1,825 lines in one PR was too far over ~1,200): three PRs, W2a-2a-i (Tasks 1–4, gate 4G), W2a-2a-ii (Tasks 5–7), W2a-2b (Tasks 8–9). Header table, three goals, "Known until W2a-2b" (with W2a-2a-ii), per-PR Review Focus (i-1 to i-8, 1–10, 11–12), File map, gates (4G: Playwright count unchanged; Task 7: +12 per browser; Task 9: +3), three PR outlines; W2a-2a-ii's branch `feat/0109-w2a2a-guard-on-create-form`, base file and Task 5 Step 0; W2a-2b's branch, base file and Task 8 Step 0. D10 is a ruling (DC14). Task numbers kept; gate 4G is the only new one. |
| m1 (traversal with the dialog open) | accepted | D4: `returnToGuardEntry` closes a `back` dialog; `ask` keeps the first focus target (`pendingRef`). Two Task 4 tests. |
| m2 (scroll jump) | accepted, corrected | The proposed "manual before and after the push" would make every later page `manual` (modes are inherited on push, F25). Built: `manual` before the push, `auto` after it and on `release`'s pop (DC13). Task 4 test; spec cases 2 and 8. |
| m3 (idempotent `release`) | accepted | `releasingRef` (D4); Task 4 test. |
| m4 (failed save) | accepted | Task 5 test "a failed save stays armed …" and a mutation that kills it. |
| m5 (Task 3 guards) | accepted | The two tests are marked guards in Task 3. |
| m6 (`expect.poll` for focus) | accepted | Spec case 1. |
| m7 (inherent limits) | accepted | D4 "Known limits"; W2a-2a-ii PR outline. |
| m8 (H1 outline) | accepted as an owner question | D6 note; W2a-2a-ii PR owner questions. Nothing built. |
| m9 (mutation texts) | accepted | Task 3 (real-traversal tests replace the synthetic Forward test), Task 5 (inline defaults name only "keeps the start date …"), Task 6 (the token mutation's real failure). |
| m10 (Task 2 subset note) | accepted | D4 "Task 2's subset" excludes the `"back"` member and branch explicitly; "Task 3's subset" added. |
| m11 (lock directory) | accepted | `mkdir -p` before every `flock` (Global Constraints, Tasks 6, 7, 9). |
| m12 (guarded link's own `onClick`) | accepted | W2a-2a-ii PR outline, "Known limits". |

**Re-check** (the "Re-check after revision" section of the same review file; all four accepted)

| Finding | Ruling | What changed, and where |
|---|---|---|
| R-M1 (own entry left `manual`) | accepted; the test as written did not work, so it was changed | D4 code: `window.history.scrollRestoration = "auto";` as the mount effect's first line, and before the guard's `history.back()` in the clean pass-through and in Discard after Back. D4's Task 3 subset leaves those lines to Task 4. State table rows (mount, Back while clean, Discard after Back), DC13, Review Focus i-8. Task 4: two new tests ("mounting on an entry left manual sets it back to auto", and an `it.each` over armed/Discard and clean/pass-through), new expectations for the scroll-mode test (`["auto", "manual", "auto"]`, then `["auto", "manual", "auto", "auto"]`) and three mutations. The review's `it.each` assertion ("`auto`, `back` last") cannot fail in jsdom, because the push's own `"auto"` is already the last value before `back()`. Found by running it; Task 4 uses a per-entry accessor instead, keyed by URL and state. Prototype: 41 tests pass (hook 29, create form 7, dialog 4, menu 1); deleting the mount line fails two tests, and deleting either pre-`back()` line fails its `it.each` row; on the Task 3 subset all three new tests are RED. Task 4 is now ≈ 355 lines, W2a-2a-i ≈ 1,230. |
| R-M2 (where a later defect goes) | accepted, with the coordinator's merge rule | New Global Constraints rule "Defects found by a later pull request": stop and report; a fix in the pull request's own files stays there; a fix in the hook, dialog, `navigation-guard`, `form-values` or messages goes in its own hook-fix pull request cut from `main`; after the owner merges it, `main` is merged into the feature branch (a pushed branch is never rebased; one never pushed may be recut), and the task is re-run; browser-history failures stay R1. Task 5 Step 4, Task 6 Step 4, Task 8 Step 4, the W2a-2a-ii file map, and gates 7 and 9 (failure routing, plus moving the base file to `git merge-base HEAD origin/main` after such a merge, so the scope check does not count the hook fix) now say so. |
| R-m1 (two more known limits) | accepted | D4 "Known limits": Discard from Back after a reload lands on the old document's empty form; in a new tab the walk gets no `popstate`, so a later Forward is sent back to the released form. Both written out in the W2a-2a-ii PR outline. |
| R-m2 (prototype counts) | accepted | Gate 4G says "every Task 1–4 test" without numbers. The self-review states that the prototype's files are not one-to-one with the tasks (5 dialog tests and 35 hook `it`s declared), gives the measured counts, and says "Task 2's tests as in the first plan's prototype". |

## Self-review notes

- **Design coverage for W2a-2** (§21 row and the sections it draws on):
  - §11 dialog text and order → D3, D5, Task 1.
  - Arming (Adv M2) → Task 2.
  - The create form's defaults in state and `dirty` by value (Adv N1) → Task 5.
  - Item 1 (`beforeunload`) → Tasks 2, 4 and 6.
  - Item 2 (links) → Task 2, plus DC2.
  - Item 3 (`confirmNavigation`, navbar search, mobile search, `BackButton`; and Sign Out, DC15) → Tasks 1 and 2 (W2a-2a-i), Task 8 (W2a-2b).
  - Item 4 (the marked entry, pass-through, Forward, Adv M3, N7, GL S9) → Tasks 3, 4 and 6, plus DC3, DC5, DC11, DC12.
  - Item 5 (`release`) → Tasks 3, 4 and 5 (with `router.push`; replace is W2a-14).
  - Item 6 (Sign In) and drafts → W2a-16.
  - The fallback → D9 (specified, observed, not built).
  - §2 `BackButton` `href` → Task 8.
  - §7.10 Discard focus → Tasks 2 and 4, plus DC6.
  - §8.6 → Task 1.
  - §14 → D5.
  - §16 `navigation-guard.test.ts`, the hook test and `create-form-guard.spec.ts` → Tasks 1–4, 6 and 8. Every §16 case is there; Escape and close are added by DC10.
  - §20 R1 → D9, Task 6 and the manual check.
- **Two readings of the design, and what this plan picks:**
  - **The mobile search overlay.** The §21 row says only "navbar search wrapped"; §3, §9.4 and §11 item 3 include `mobile-search-overlay.tsx`. Included (one line and two tests), because §11 is the behaviour spec and the row is a summary.
  - **`formRef`'s role** is unstated. It is used as the locator for the H1 fallback (DC7).
  - **Size.** The row says ~850; the whole needs ≈ 2,255. Three PRs, as ruled: W2a-2a-i ≈ 1,230, W2a-2a-ii ≈ 635, W2a-2b ≈ 390 (D10).
  - **Task 4 does not depend on Task 5.** Every prototype test behind Tasks 1–4 renders its own harness; none renders `CreateGameForm`. The create-form tests, and the "remove `onClickCapture`" mutation, are Task 5's and land in W2a-2a-ii.
- **Could not be turned into a task:** the fallback itself (needs the owner); the intervention check (needs a real Chrome window and a person); a scroll-offset assertion; the no-previous-entry edge.
- **Placeholder scan:** every step names its files, tests, assertions, commands and the decision it implements. No "TBD" and no "handle edge cases".
- **Name consistency:** these names are spelled the same in D1–D10, the tasks and the gates:
  - `registerNavigationGuard`, `confirmNavigation`, `sameFormValues`, `DiscardChangesDialog`, `useUnsavedChangesGuard`, `UnsavedChangesGuard`;
  - `onUserInput`, `release`, `disarm`, `showDialog`, `GUARD_BROWSER_BACK`, `RELEASE_TIMEOUT_MS`, `DISCARD_WALK_LIMIT`, `DOC_TOKEN`, `guardToken`, `pathOf`, `__pgGuard`, `onGuardEntryRef`, `guardHrefRef`, `pendingRef`, `releasingRef`, `discardWalkRef`, `discardPathRef`, `leavingRef`, `createDefaultValues`;
  - `__pgPops`, `__pgBacks`, `__pgNativeBack`, `browserBack`, `browserForward`, `crossDocumentBack`.
- **Prototype evidence.** D1–D4 and D7 were prototyped in the scratchpad against this repo's packages, and the D4 block above is the prototype's code (diffed; only line wrapping differs).
  - The prototype's test files are not a one-to-one copy of the tasks' test lists (the tasks declare 5 dialog tests and 35 hook `it`s, 10 + 13 + 12, more at run time with the `it.each` rows; the prototype has fewer, some combined). After the re-check's R-M1 change, all 40 prototype tests passed (hook 29, create form 7, dialog 4), and `tsc` and the repo's ESLint were clean. A sign-out menu probe (open the menu, find "Sign Out", click) passed as well.
  - "Task 3's subset" was built as its own file and run against the prototype's hook tests (Task 2's tests as in the first plan's prototype): every Task 2 and Task 3 test there passed, the two Task 4 guards passed, and exactly the eleven other Task 4 tests failed (eight from the review, three from the re-check). So the RED and guard lists of Tasks 3 and 4 are measured, not guessed.
  - Every Vitest mutation listed in Tasks 1, 3, 4 and 5 was applied (Task 3's to the Task 3 subset, the rest to the final hook) and failed its named test. The Task 2 mutations are unchanged from the first plan and were run then.
  - Playwright was not run (the brief forbade it). The Playwright mutations in Task 6 are reasoned from the code, not run; everything engine-specific is Task 6's to prove.
