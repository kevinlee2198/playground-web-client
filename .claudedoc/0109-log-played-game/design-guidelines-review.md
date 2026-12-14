# W2a design: Web Interface Guidelines review

Reviewed: `design.md` in this folder, against requirements §14–§16, `CLAUDE.md`, and the components the design reuses.

## Guideline source

- **Fetched:** yes, on 2026-12-11 at 00:20 UTC (2026-12-10 local), from `https://raw.githubusercontent.com/vercel-labs/web-interface-guidelines/main/command.md`, as `SKILL.md` directs.
- **How the text was obtained:** the fetch tool would not return the file word for word. It returned it section by section, with each rule in the file's own wording. The quotes below come from that copy.
- **Sections applied:** Accessibility, Focus States, Forms, Animation, Typography, Content Handling, Images, Performance, Navigation & State, Touch & Interaction, Safe Areas & Layout, Dark Mode & Theming, Locale & i18n, Hydration Safety, Hover & Interactive States, Content & Copy, and the Anti-patterns list.
- **WCAG 2.2 AA:** cited only where the guidelines are silent. Each such point says so.
- **Checked in the code:** every claim about an existing component was read in this worktree. Every Base UI behaviour was read in `@base-ui/react` 1.6.0 (`node_modules` of the main checkout, the same version as `package.json`).

**Counts:** 7 Must fix, 18 Should fix, 20 Consider.

---

## Must fix

### M1. The sticky Save bar sits under the fixed mobile tab bar

- **Design:** §7.1 item 8 and §13 X1.
- **Guideline:** "Sticky headers/footers/overlays must not cover the focused element". Requirement X1: "The primary action … sits within thumb reach at the bottom … and never covers the field being typed in."
- **What is wrong:** the design never mentions `TabBar`.
  - For signed-in users below `lg`, `src/components/playground/tab-bar.tsx` is `fixed inset-x-0 bottom-0 z-40`. `/game/log` and `/game/plan` are always signed in.
  - A `sticky bottom-0` Save bar in the page flow therefore sits behind the tab bar whenever the bar is showing.
  - The tab bar also slides in and out with scroll direction, so Save Game is covered and uncovered as the user scrolls.
  - `scroll-mb-24` (96 px) assumes only the Save bar. With both bars the covered strip is about 64 px + Save bar + safe area.
  - The design hides the FAB on these routes (§2) but leaves the tab bar.
- **Change to the design:**
  - Add `tab-bar.tsx` to §3 and §9.4, and hide `TabBar` on `/game/plan` and `/game/log` in the same way as the FAB (an `isFormPage` check).
  - The `<body>` `pb-16` then has to drop on those routes too, or the Save bar sits 64 px above the bottom edge. Have the layout read the same route check, or give the Save bar `bottom-0` inside a container with `-mb-16 lg:mb-0`.
  - Replace the per-field `scroll-mb-24` with one `scroll-padding-bottom` on the scrolling element, equal to the Save bar's height. It covers focus, `scrollIntoView` and the focus-first-error scroll in one place.
  - Add a Playwright check at 360 × 640: focus the caption textarea and the last score input, then assert that their rects do not intersect the Save bar's rect.
  - If the owner wants the tab bar kept on these routes, the Save bar must instead sit at `bottom-[calc(4rem+env(safe-area-inset-bottom))]`, and the tab bar must not hide on scroll on these routes.

### M2. The Back control is a `<button>`, which the unsaved-changes guard does not catch

- **Design:** §2 (`BackButton` to `/game`) and §11 item 2 ("In-app links, including … the form's own Back button: a capture-phase `click` listener … for same-origin `a[href]`").
- **Guideline:** "`<button>` for actions, `<a>`/`<Link>` for navigation"; "Links use `<a>`/`<Link>` (Cmd/Ctrl+click, middle-click support)"; "Warn before navigation with unsaved changes".
- **What is wrong:** `src/components/game/back-button.tsx` is a `<button>`.
  - It calls `router.back()` when `document.referrer` starts with the origin, and `router.push("/games")` otherwise.
  - The guard listens only for `a[href]`, so the `router.push` branch leaves a dirty form with no prompt.
  - It also goes to `/games`, not to `/game` as §2 says.
  - `document.referrer` is the referrer of the first document load and does not change on client-side navigations. A user who arrived from a search engine and then navigated inside the app to `/game/log` always takes the `/games` branch.
  - The `router.back()` branch reaches the dialog only through the history sentinel (§11 item 3), which the design itself rates as its riskiest piece (R1).
- **Change to the design:**
  - On `/game/plan` and `/game/log`, render the back control as `<Link href="/game">` styled with `buttonVariants({ variant: "ghost" })` and an `aria-hidden` arrow. Name it `GameFormBackLink`, or add an `href` prop to `BackButton` that renders a `Link`.
  - Give it a specific label, "Back to Create Game", instead of "Back" (`game.create.back`). See C1.
  - State in §11 that the guard covers this link through the `a[href]` path.
  - Add a test that the back link on a dirty form opens "Discard this game?" on all three engines.

### M3. Each `FieldError` is its own `role="alert"`, which contradicts X14 and the design's own wiring

- **Design:** §7.4 "Wiring", §13 X5 and X14 ("Form errors use `role="alert"` once, on submit").
- **Guideline:** "Async updates (toasts, validation) need `aria-live="polite"`"; "Errors inline next to fields; focus first error on submit". Requirement X5 says errors are "announced to screen readers, and … tied to the field".
- **What is wrong:**
  - `src/components/ui/field.tsx` `FieldError` renders `<div role="alert">` and never sets an `id`.
  - When a submit fails with several errors, every field error, the form `Alert` (also `role="alert"` in `alert.tsx`) and the focus move all speak at once. Assertive alerts interrupt one another, so the user hears a jumble.
  - The `onBlur` validators (§7.2) fire an assertive alert as the user tabs into the next field, cutting off that field's own announcement.
  - "Tied with `aria-describedby`" needs an id that `FieldError` does not generate.
  - The existing `form-field.tsx` helpers never set `aria-invalid` or `aria-describedby` on the control, so there is no pattern to copy.
- **Change to the design:** add a "Field error wiring" paragraph to §7.4.
  - Every field error is `<FieldError id={`${fieldId}-error`} role={undefined}>`. Props spread after the built-in `role`, so this removes it. The control gets `aria-invalid` and `aria-describedby="{fieldId}-description {fieldId}-error"`.
  - On a submit failure, nothing is live. Focus moves to the first invalid control, which reads its label, its "invalid" state and its error through `aria-describedby`.
  - The form `Alert` keeps `role="alert"` only for form-level failures, where focus goes to the `Alert` itself (`tabIndex={-1}`). When the first error is a field, render the `Alert` without a live role.
  - Errors caused by an action elsewhere ("This side has too many players." after a format change, `noRoomForYou`) are also spoken once through the polite announcer of S2.
  - Add a Vitest case: after a failed submit with three errors, at most one element with `role="alert"` is in the document.

### M4. Focus is lost when the focused control disappears

- **Design:** §7.1–§7.2 (search hidden when a side is full, chip Remove, Skip, Remove Set and Remove Game), §8.3 (Remove Me followed by `router.refresh()`), §8.4 (C3), §8.5 (Add Players hidden when full), §9.3 (Add Score).
- **Guideline:** "Interactive elements need visible focus" and the keyboard rules. WCAG 2.4.3 Focus Order (from WCAG): when the focused element is removed, focus falls to `<body>` and the keyboard user is sent back to the top of a long page.
- **What is wrong:** the design never says where focus goes in these cases. Each one is certain to happen:
  1. **A singles side fills.** The user types a name in the singles search and presses Enter. The side is now full, so `PlayerSearch` is hidden (§7.1, §12) while it holds focus.
  2. **A chip is removed.** Pressing "Remove {name}" removes the chip that contains the focused button.
  3. **Skip, No Score.** The score fields and the Skip button are replaced by "No score" with Add Score.
  4. **Remove Set and Remove Game** delete the card that holds the button.
  5. **Remove Me, then `router.refresh()`.** This is the owner or editor branch. The dialog closes and returns focus to the Remove Me opener, which no longer exists.
  6. **C3 removal.** The removed person's row, which held the opener, is gone.
  7. **Add Players.** After a success that fills a capped side, the Add Players opener is hidden.
  8. **Add Score.** After a successful save the server sets `scoreRecorded`. "Add Score" disappears, but `game-score-block.tsx` `handleClose` focuses `editButtonRef`. Focus goes to that ref only if the pencil button now renders in its place.
- **Change to the design:** add a "Focus after removal" table to §7 and §8.

| Case | Focus goes to |
|---|---|
| Search hidden because the side filled | the new chip's Remove button |
| Chip removed | the next chip's Remove button, else the previous chip's, else that side's search input |
| Skip, No Score | the Add Score button that replaces it |
| Add Score (in the flow) | the first score input |
| Remove Set n | Set n−1's first input, or "Add Set" |
| Remove Me with refresh | the participants section heading (`tabIndex={-1}`) |
| C3 removal | that heading |
| Add Players dialog closes on a full side | the team card heading (`tabIndex={-1}`) |
| Score saved on the game page | the score block heading, or the pencil button if present |

- Use Base UI's `finalFocus` on the dialogs for the cases where the opener may be gone.
- Add a Vitest case for the full-singles case and for chip removal: `document.activeElement` is not `document.body`.

### M5. "`size="icon"` or `min-h-11`" does not give 44 px targets

- **Design:** §13 X2 ("Remove chips, set add and remove, Add Time, Skip and Swap are `size="icon"` or `min-h-11`"), §7.1 item 8 (Save Game), §8.3–§8.5 dialog buttons.
- **Guideline:** "Checkboxes/radios: label + control share single hit target (no dead zones)". Requirement X2 says touch targets are at least 44×44 px, including the "Remove {name}" controls and the score steppers.
- **What is wrong:**
  - In `button-variants.ts`, `size="icon"` is `size-9`, which is 36 px. "or" makes 36 px a compliant reading.
  - `min-h-11` alone leaves the width at the text width, so a text button gets a 44 px height and a narrow hit area.
  - The default button, which Save Game, Add Score, Copy Link and the dialog actions use, is `h-9` (36 px), and its size is unspecified.
  - The `Checkbox` is `size-4`, and its `after:-inset-x-3 -inset-y-2` hit area is about 40 × 32 px.
- **Change to the design:** in §13 X2:
  - Every icon-only control is `size="icon"` plus `min-h-11 min-w-11`. Existing code already does this in `individual-participant-list.tsx` and `team-card.tsx`.
  - Text buttons in the flow and the dialogs (Add Time, Remove Time, Skip No Score, Swap Sides, Add Set, Add Score, Copy Link, Remove Me, the dialog actions) are `min-h-11 px-3`.
  - Save Game is `h-11 w-full`.
  - "I didn't play in this game" is a `FieldLabel` that wraps the `Checkbox` and the text, `min-h-11 items-center`, so the whole row is the target.
  - The sport and format radio cards are at least 44 px tall.
  - Add a Playwright assertion at 360 px that each of these has a bounding box of at least 44 × 44.

### M6. Copy Link has no fallback when the clipboard write fails

- **Design:** §6 "Copy Link"; copy key `share.copyFailed`.
- **Guideline:** "Error messages include fix/next step, not just problem".
- **What is wrong:** on failure the user gets only the toast "Couldn't copy the link."
  - `navigator.clipboard` is missing outside secure contexts. The design itself notes the LAN-IP case in §7.2.
  - The write can be refused (permissions, an embedded webview, older iOS).
  - Members usually arrive from a notification, which links `/game/{id}` with no `?t=` (§6). For them the address bar is not a working share link, so a failed copy leaves no way to share the game. Sharing is the product of a logged PUBLIC game.
  - A toast is also the only channel, and it times out (Base UI's default is 5 s).
- **Change to the design:** in §6, on failure (or when `navigator.clipboard` is undefined):
  - open a small `Dialog` titled "Share Link" holding a read-only `<Input>` with the full URL, selected on open (`onFocus={e => e.currentTarget.select()}`), and the description "Copy this link to share the game.";
  - change `copyFailed` to "Couldn't copy the link. Select it and copy it yourself.", used as the dialog's description.
  - Optionally, on coarse pointers, prefer `navigator.share({ url })` when it exists, with Copy Link as the fallback. See C16.
  - Add a Playwright case with `writeText` stubbed to reject: the dialog opens with the URL.

### M7. The organizer's singles removal deletes a score with no confirmation

- **Design:** §8.4 ("the singles list removes without a dialog, as today"), D16, Q4.
- **Guideline:** "Destructive actions need confirmation modal or undo window—never immediate".
- **What is wrong:** on a recorded singles game, the organizer's `X` deletes that side and its score immediately. The design acknowledges this in D16. The guideline gives no exception for "nothing beyond the score is lost": the score is the recorded result.
- **Change to the design:**
  - Answer Q4 "Yes" on the strength of this rule. On a recorded game, every organizer removal opens `RemovePlayerDialog`.
  - When the person has no stats, the description is "Their side and its score will be removed." (singles) or omitted (teams, where the side and its score stay). A new key, `removeSideDescription`, holds it.
  - Keep "Their stats in this game will be deleted." as an added sentence when they have stats.
  - Update D16, Q4, the §12 table, and the `individual-participant-list.test.tsx` case.
  - If the owner keeps D16, an undo is the minimum the guideline accepts: a toast "Removed {name}." with an **Undo** action held for 10 s, with the server call deferred until it expires. That is more work than the dialog.

---

## Should fix

### S1. The search status rows cannot work as designed

- **Design:** §8.1 "Status rows" ("Searching…" polite, inside the list; "No people found"; "Couldn't search. Try again."); §12 PlayerSearch row.
- **Guideline:** "Async updates (toasts, validation) need `aria-live="polite"`"; "Handle empty states".
- **What is wrong:**
  - A listbox may contain only options and groups, so status rows "inside the list" are invalid children.
  - Base UI's `Combobox.Empty` (role `status`) shows only when the list has no items. The guest option is an item whenever 1–50 characters are typed, so "No people found" would never render through `ComboboxEmpty`.
  - The number of results is never announced.
  - There is no state for one typed character, where accounts are not searched (§8.1, "from 2 characters").
- **Change to the design:**
  - Use Base UI's `Combobox.Status` (`role="status" aria-live="polite" aria-atomic`). The shadcn wrapper does not export it; import it from `@base-ui/react`, or add a `ComboboxStatus` export to `ui/combobox.tsx`.
  - Render it inside `ComboboxContent` but outside `ComboboxList`, with these messages:
    - "Searching…";
    - "{count, plural, one {# person} other {# people}} found";
    - "No people found. You can add “{name}” as a guest.";
    - "Couldn't search. Try again, or add “{name}” as a guest.";
    - at one character, "Type 2 or more letters to search people."
  - Debounce the status to the settled state, so "Searching…" is not spoken on every keystroke.
  - Add the keys to §14.

### S2. Adding, removing and swapping players are not announced

- **Design:** §7.1 (picking clears the input and closes the popup), §7.2 (Swap Sides, "I didn't play"), §7.3 (bestOf), §8.5 chips.
- **Guideline:** "Async updates … need `aria-live="polite"`". Requirement X14 says inline status messages are announced without moving focus.
- **What is wrong:** after Enter picks a person, the input clears, the popup closes and a chip appears above. Nothing tells a screen-reader user that it worked or which side it went to. The same is true of Swap Sides (focus stays on the button while the whole form changes), "I didn't play" restoring "You", and a chip removal.
- **Change to the design:**
  - Add one visually hidden `<div role="status" aria-live="polite">` per form (log form, Add Players dialog), fed by a small `announce(text)` helper.
  - Messages, added to §14:
    - "{name} added to {side}.";
    - "{name} removed from {side}.";
    - "Sides swapped.";
    - "You were added back to {side}.";
    - "Score cleared because the sport changed." (see S5).
  - `{side}` is the team name when one is set, else "Side 1" or "Side 2".

### S3. Two controls share the label "Add Players", and Swap Sides is in two places

- **Design:** §7.1 item 3 and §13 X4.
- **Guideline:** "Form controls need `<label>`"; "Use semantic HTML … before ARIA". WCAG 1.3.1 and 2.4.6 (from WCAG): labels must identify the control; duplicate names are ambiguous when browsing form controls.
- **What is wrong:**
  - Both sides have a search labelled "Add Players" and, for team formats, an input labelled "Team name". A screen-reader user moving by form field hears the same names twice with no side.
  - §7.1 puts Swap Sides "between them", but X4 says it and the checkbox "sit after Side 2" in tab order. That splits visual order from focus order, contrary to WCAG 2.4.3 and 1.3.2.
- **Change to the design:**
  - Each `SideEditor` is a `FieldSet` with `FieldLegend` "Side 1" or "Side 2". With a team name set, use "Side 1: {team name}", kept current.
  - The search and name labels stay visually "Add Players" and "Team name", and are named in context by the fieldset.
  - Place Swap Sides between the two fieldsets in both the DOM and the layout, and remove the X4 sentence.
  - "I didn't play in this game" follows Side 2, in both the DOM and the layout.

### S4. The focus targets for non-input errors are unspecified, and fixed errors stay on screen until the next Save

- **Design:** §7.4 "Focus" and §7.2 "Validators".
- **Guideline:** "Errors inline next to fields; focus first error on submit".
- **What is wrong:**
  - The ordering lists targets (sport, Side 1, score, visibility, the form `Alert`) without saying which element receives focus. A side, a radio group and the score section are not focusable, and the score area has many inputs.
  - With TanStack's `onSubmit` validator, a client error stays on screen after the user corrects the value, until Save is pressed again. The user cannot tell that the fix worked.
- **Change to the design:**
  - Add a "focus target" column to the §7.4 ordering:
    - **sport:** the checked radio, else the first one;
    - **side:** that side's search input, which carries `aria-describedby` for the side error, or the first chip's Remove button when the search is hidden;
    - **score:** the first blank or invalid score input;
    - **visibility:** the checked radio;
    - **form:** the `Alert`, which has `tabIndex={-1}`.
  - After the first failed submit, revalidate each field on change (TanStack `onChange` validators gated on `form.state.submissionAttempts > 0`), so an error clears as soon as it is fixed.
  - Optional: when more than one error exists, start the form `Alert` with "Fix {count, plural, one {# problem} other {# problems}} to save." See C9.

### S5. The score fields lack names and a tab order, and changing the sport clears an entered score without notice

- **Design:** §7.1 item 1 ("Choosing a sport clears … the score if the sport changed"); §7.5; §13 X1 and X3; and "Remove Set n" in §14.
- **Guideline:** "Form controls need `<label>`"; "Destructive actions need confirmation modal or undo window—never immediate"; "Use correct `type` … and `inputmode`" (already met).
- **What is wrong:**
  - Each set card has two to four number inputs. Their visible labels, their accessible names and the place where the conditional tiebreak input appears are unspecified.
  - A `RadioGroup` changes its value on arrow keys. Arrowing through the sport cards to reach Volleyball wipes an entered tennis score at the first step, with no notice.
- **Change to the design:**
  - Each input has a visible `FieldLabel` with the side's name (team name, player name or "Side 1"). The set card is a `FieldSet` with `FieldLegend` "Set {n}". The accessible name is then "Set 1, Dev Lee".
  - The tiebreak input renders directly after the losing side's games input, with the label "{name} tiebreak points".
  - DOM order equals tab order: A, B, then the tiebreak.
  - Add `enterKeyHint="next"` and `tabular-nums` to each input.
  - Keep the score in state per shape. Clear it only when the shape changes (totals ↔ sets), and then announce "Score cleared because the sport changed." through S2's announcer.
  - Alternatively, keep the old score until the user edits the new fields.

### S6. Disabling the Save button drops focus, and editability during a save is inconsistent

- **Design:** §7.6 step 1 ("`disabled` and `aria-disabled`"); §12 Log row ("inputs stay editable") against §12 Score row ("inputs disabled while saving").
- **Guideline:** "Submit button stays enabled until request starts; spinner during request".
- **What is wrong:**
  - Setting `disabled` on the button the user just pressed removes it from the focus order. Most engines blur it to `<body>`, so after a failure focus starts from the top of the page. The design then moves focus to the first error, but in the success path focus is on `<body>` until the page unmounts.
  - The two rows contradict each other.
  - Edits made while a save is in flight are silently discarded when the save succeeds, which breaks §14's "no failure loses what the user entered" in spirit.
- **Change to the design:**
  - Use Base UI `Button`'s `focusableWhenDisabled` with `disabled={isPending}`. Base UI then renders `aria-disabled` and keeps focus.
  - Show `Loader2` (`animate-spin motion-reduce:animate-none`, `aria-hidden`) beside "Saving…".
  - While pending, set `aria-busy="true"` on the `<form>` and `readOnly` on every text and number input. Disable the radios, checkboxes, search and the Add and Remove buttons with `focusableWhenDisabled`, so focus is never dropped.
  - State that one rule in §12 and remove "inputs stay editable".

### S7. The native date and time inputs are better described than they behave

- **Design:** §5.3 "Inputs", D5, §13 X12, §18.
- **Guideline:** "Dates/times: use `Intl.DateTimeFormat`"; "Errors inline next to fields". Requirement X12: "Unselectable dates are announced as unavailable." Requirement L2: "The date picker cannot select a future date or a date more than 2 years ago."
- **What is wrong:**
  - **`min`/`max` limits:** iOS Safari's date wheel ignores `min` and `max`, so out-of-range dates can be picked there. Chromium greys them out but does not announce them as unavailable to screen readers.
  - **Range not stated:** nothing tells a screen-reader or keyboard user what the range is before they pick.
  - **Errors appear late:** the L2 errors appear only on blur or submit (§7.2), so on iOS a wrong pick is silent until the user leaves the field.
  - **Time zone not stated:** the time is read in the device's zone, and nothing says so.
  - **No upper bound for today:** the time field has no `max` when the date is today.
- **Change to the design:** in §5.3:
  - **State the range in the field.** Give the date field a `FieldDescription` (linked by `aria-describedby`) that reads "Between {min} and today.", formatted with `format.dateTime(…, { dateStyle: "medium" })`. That puts X12's "unavailable" information in words for every engine.
  - **Validate on change.** Run the date and time checks on change as well as on blur, so the L2 message appears as soon as a wrong date is picked.
  - **Name the time zone.** Add the description "In your time zone ({zone})." to the time field, with `zone` from `Intl.DateTimeFormat(locale, { timeZoneName: "long" })`.
  - **Bound today's time.** Set `max` on the time input to the current `HH:mm` when the date is today.
  - **Mark the date required.** Add `required` and `aria-required="true"` to the date input. With `noValidate`, this only labels it as required.
  - **Correct X12 and §18.** Say that the native inputs meet L2 through validation rather than the picker on iOS, so testers don't file it as a bug.

### S8. The dialogs leave initial focus, return focus, error display, colour and sizing unspecified

- **Design:** §8.3 RemoveMeDialog, §8.4 RemovePlayerDialog, §8.5 AddPlayersDialog, §11 DiscardChangesDialog, §12, §13 X7.
- **Guideline:** "Destructive actions need confirmation modal …"; "`overscroll-behavior: contain` in modals/drawers/sheets"; "Error messages include fix/next step". WCAG 1.4.3 contrast (from WCAG).
- **What is wrong:**
  1. **Initial focus.** Base UI focuses the first tabbable element, so the default action depends on DOM order, which the design doesn't fix. For Remove Me, C3 and Discard it must be the safe action.
  2. **Return focus.** Discard opens from an intercepted link click or a `popstate`. Safari does not focus links on click, so "return focus to the opener" falls back to `<body>`.
  3. **Errors.** Remove Me and C3 failures are a toast while "the dialog stays open". Base UI keeps `aria-live` regions exposed under a modal (`markOthers` spares them), so the message is spoken. Visually, though, the toast portal renders before the dialog portal at the same `z-50`, so it sits under the dialog's `backdrop-blur-xs` overlay: blurred and not clickable.
  4. **Colour.** "Remove Me (destructive)" does not say how. The existing team-card confirmations, which §8.4 keeps, use `bg-destructive text-destructive-foreground`. `--destructive-foreground` is not defined in `globals.css`, so that class does nothing and the label inherits `--popover-foreground`. The result is about 3.4:1 in light mode and about 2.1:1 in dark mode (computed from the OKLCH lightness values), below 4.5:1.
  5. **Sizing.** `DialogContent` has no maximum height or overflow. On a 320 × 640 phone with the keyboard open, a centred Add Players dialog (search, chips, `Alert`, footer) can be partly off screen, with the combobox popup squeezed into `--available-height`.
  6. **Add button.** "Add button disabled until ≥ 1 picked" disables a submit with no reason given.
- **Change to the design:** add a "Dialog rules" paragraph to §8.
  1. In every `AlertDialogFooter`, put `AlertDialogCancel` first in the DOM and pass `initialFocus` to it: Cancel for Remove Me and C3, Keep Editing for Discard.
  2. Pass `finalFocus` with a fallback: for Discard, the element that had focus before the dialog opened, else the H1; for the participant dialogs, M4's table.
  3. Show failures inside the dialog as `<Alert variant="destructive">` above the footer, as AddPlayersDialog already does, and drop the toast in that case.
  4. Confirm buttons are `<AlertDialogAction variant="destructive">`. §9.4 also fixes the team-card dialogs' undefined `text-destructive-foreground`, or adds `--destructive-foreground` to `globals.css`.
  5. Add Players uses `DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain"`. Below `sm`, consider top alignment (`top-4 translate-y-0`) so the keyboard does not cover the search.
  6. Keep Add enabled. Pressing it with nothing picked shows "Pick at least one person." under the search.

### S9. Three gaps in the Back guard

- **Design:** §11, §2 (E4 `router.replace`), §7.6 (session ended).
- **Guideline:** "Warn before navigation with unsaved changes (`beforeunload` or router guard)". This explicitly allows intercepting Back. The confirmation is acceptable. These gaps are not.
- **What is wrong:**
  1. **A dead Back press.** "Becoming clean again: the sentinel is left in place … going Back from it lands on the same form." The user presses Back and nothing visible happens, so Back looks broken.
  2. **E4 breaks Back.** The plan form pushes its sentinel when it becomes dirty, giving the history `[choice, plan, plan-sentinel]`. "Log It Instead" then calls `router.replace`, which replaces the sentinel, giving `[choice, plan, log]`. Back from the log form now returns to the abandoned plan form, which contradicts §2 ("Back from the log form returns to the choice") and E2.
  3. **Sign In shows a browser prompt.** On `unauthorized`, Sign In starts an OAuth full-page navigation while the guard is still on, so `beforeunload` shows "Leave site?" at the moment the design promises the entries are kept.
- **Change to the design:**
  1. In the `popstate` handler, when `when` is false and the URL is unchanged, call `history.back()` once more, so a clean sentinel is passed through.
  2. Before E4's switch, turn the guard off and call `history.back()` to drop the sentinel, then `router.replace(...)`. Alternatively, make "Log It Instead" a `Link` with `replace` (S14) and have the guard pop its sentinel before following a link it allows. Add a Playwright case: plan form dirtied, Log It Instead, Back lands on `/game`.
  3. Turn the guard off after the draft is written and before `signIn.oauth2`.

### S10. Reduced motion covers only the toast

- **Design:** §9.4 Toast, §13 X11, §15 (`Skeleton`, `Dialog`, `AlertDialog`, `combobox`).
- **Guideline:** "Honor `prefers-reduced-motion` (provide reduced variant or disable)".
- **What is wrong:**
  - `ui/skeleton.tsx` is `animate-pulse`. The design adds `motion-reduce:animate-none` only to the score-fields skeleton, not to `log/loading.tsx`.
  - `DialogContent`, `AlertDialogContent` and `ComboboxContent` use `tw-animate-css` zoom and slide (`data-open:zoom-in-95`, `slide-in-from-top-2`), which do not respect reduced motion.
  - `globals.css` has a reduced-motion rule only for `.ptr-dot`.
- **Change to the design:**
  - Add `motion-reduce:animate-none` to `skeleton.tsx` itself, so `loading.tsx` and the score chunk are covered.
  - Add `motion-reduce:animate-none` to the popup class lists of `dialog.tsx`, `alert-dialog.tsx` and `combobox.tsx`, or one rule in `globals.css`: `@media (prefers-reduced-motion: reduce) { [data-slot$="-content"], [data-slot$="-overlay"] { animation: none; } }`.
  - List these files in §3 and §9.4, and extend the Playwright reduced-motion check to one dialog.

### S11. The caption counter is a live region that speaks on every keystroke

- **Design:** §7.1 item 5 ("a polite `{count}/1,000` counter … from 900 characters").
- **Guideline:** "Async updates … `aria-live="polite"`" (sparingly); "Numbers/currency: use `Intl.NumberFormat`".
- **What is wrong:**
  - From 900 characters on, every character typed queues an announcement. That drowns out what the user is typing.
  - "1,000" is hard-coded with an English thousands separator.
- **Change to the design:**
  - The visible counter is not live. Tie it to the textarea with `aria-describedby`, so it is read on focus.
  - Announce through S2's announcer only when the count crosses 900, 990 and 1,000: "{remaining, plural, one {# character} other {# characters}} left." and "At the limit.".
  - Make the key `"{count, number}/{max, number}"`.

### S12. Truncated names are shown in full only through `title`

- **Design:** §8.1 Items ("`truncate` and the full name in `title`"), §13 X13 ("`truncate` plus `title` in chips and combobox rows"), §8.2 rows.
- **Guideline:** "Text containers handle long content: `truncate`, `line-clamp-*`, or `break-words`"; "User-generated content: anticipate short, average, and very long inputs". Requirement X13: names "wrap or shorten with the full text still available".
- **What is wrong:** `title` never shows on touch and never shows on keyboard focus. At 320 px a 50-character guest or team name is cut off in a chip with no way to read it on a phone.
- **Change to the design:**
  - Chips and combobox rows use `min-w-0 break-words` (wrapping to 2 lines, `line-clamp-2` at most, plus `title`) instead of single-line `truncate`. Names are capped at 50 characters, so wrapping is bounded.
  - Apply the same to the guest and "Former player" rows in `individual-participant-list.tsx` and `team-card.tsx` `RosterRow`, which today are `truncate` only.
  - Keep `truncate` only where a link to the full content exists.

### S13. Page landmarks and titles for the new routes

- **Design:** §2 routes table, §3.
- **Guideline:** "Headings hierarchical `<h1>`–`<h6>`; include skip link for main content". WCAG 2.4.2 Page Titled and the landmark best practice (from WCAG).
- **What is wrong:**
  - Today's `src/app/[locale]/game/page.tsx` wraps its body in `<main>`, while the locale layout already renders `<main id="main-content">`, so there are two `main` landmarks. The design moves that body to `/game/plan` and adds `/game/log` on the same pattern.
  - Neither new route's `generateMetadata` title is specified, so both read "Create Game" or "Playground".
  - §7.1's "`<section aria-labelledby>` per question" makes seven region landmarks on one form, which is noisy in a landmarks list.
- **Change to the design:**
  - New pages use `<div className="mx-auto max-w-2xl px-4 py-8">`, not `<main>`. Fix `/game` in the same pull request.
  - Titles: `/game` "Create Game", `/game/plan` "Plan a Game", `/game/log` "Log a Game You Played", each followed by the app's title suffix. These are new `generateMetadata` keys in §14.
  - Use `<section>` with an H2 but without `aria-labelledby`, so the question headings give structure without seven landmarks.

### S14. The E4 nudge is assertive, and its switch is a button

- **Design:** §2 "Past-date nudge".
- **Guideline:** "Async updates … need `aria-live="polite"`"; "`<button>` for actions, `<a>`/`<Link>` for navigation".
- **What is wrong:**
  - The nudge is an `Alert`, which is `role="alert"` (assertive). It appears while the user is still in the date popover and interrupts them. The design itself says it "is not an error" (§12).
  - "Log It Instead" navigates, but it is specified as a button calling `router.replace`, which loses Cmd-click and the link semantics.
- **Change to the design:**
  - Render the nudge as `<Alert role="status">` (props spread after the default role), tied to the date trigger with `aria-describedby`.
  - Make "Log It Instead" a `<Link replace href={logHref} className={buttonVariants({ variant: "outline", size: "sm" })}>`, with `href` built from the current sport, format, date and time. See S9 item 2 for the history fix.

### S15. Error messages with no next step

- **Design:** §7.4 table, §8.5 table, §14.
- **Guideline:** "Error messages include fix/next step, not just problem".
- **Replacements**, in §14 and the tables:

| Key | Now | Change to |
|---|---|---|
| `sideSize` | This side has too many players. | This side has too many players. Remove one to continue. |
| `accountMissing` | This account doesn't exist. | This account no longer exists. Remove it and search again. |
| `invalidScore` | This score doesn't match the game's sport. | This score doesn't fit this sport's rules. Check each set and try again. |
| `visibility` (log and edit) | This visibility isn't available for this game. | This option isn't available for this game. Choose another. |
| `alreadyInGame` | One of these people is already in this game. | One of these people is already in this game. Remove them and try again. |
| `sideFull` | This side is full. | This side is full. Remove a player before adding another. |
| `guestTooLong` | Guest names can be up to 50 characters. | Shorten the name to 50 characters or fewer. |
| `timeNotOnDate` | The time must fall on the chosen date. | Pick a time on {date}. |
| `copyFailed` | see M6 | |

- `notAddable` ("You can't add {name} to this game.") stays as it is. P12 deliberately gives no reason and no next step, and the requirement wins there.

### S16. The "Recorded by @user" link may be told apart only by colour

- **Design:** §9.3 Hero date line ("a `Link` … in `TypographyMuted`").
- **Guideline:** "Buttons/links need `hover:` state". WCAG 1.4.1 (from WCAG): a link inside text must differ from the surrounding text by more than colour, or by at least 3:1.
- **What is wrong:** a link inheriting the muted colour inside muted text is visible only on hover.
- **Change to the design:**
  - Give the link `underline underline-offset-2 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring rounded-sm`.
  - Wrap the "·" separator in `aria-hidden="true"`. See C8.

### S17. Enter in the search can submit the form, and the chevron trigger is unlabelled

- **Design:** §8.1 Behaviour and input attributes; §7.1 ("one `<form noValidate>`").
- **Guideline:** "Icon-only buttons need `aria-label`"; "Interactive elements need keyboard handlers".
- **What is wrong:**
  - When the popup has no highlighted option (still "Searching…", or the user typed and pressed Enter at once), Enter falls through to the native `<form>` submit. All of the client validation then fires and focus jumps to the first error, when the user wanted to add a guest.
  - `ComboboxInput` defaults to `showTrigger`. That is an unlabelled 24 px (`icon-xs`) chevron button that opens an empty list, below the target size and meaningless for a search.
- **Change to the design:**
  - `PlayerSearch` calls `preventDefault()` on Enter in its input when no option is highlighted. With a trimmed value of 1–50 characters and no account results, it picks the guest option.
  - Set `autoHighlight` so the first option is active as results arrive. Accounts come first, so the guest option is reached with the arrow keys, and the status text from S1 names the highlighted option.
  - Use `<ComboboxInput showTrigger={false} />`.
  - Add a Vitest case: Enter with an empty list does not call `logGame`.

### S18. Add Score reuses edit forms that the design itself rejects for small screens

- **Design:** §9.3 Score block ("opens the existing per-sport score form, which is unchanged and starts empty") against §18 ("The edit forms are table layouts that scroll horizontally at 320 px").
- **Guideline:** "Avoid unwanted scrollbars"; "Handle empty states". Requirement L4: the logger adds a score later.
- **What is wrong:**
  - The design rejects the edit forms for the flow because they fail at 320 px, then sends Add Score, the follow-up to "Skip, No Score", to the same forms.
  - §4.2 notes that the existing forms "set `0` on an empty input", so "starts empty" is likely untrue. A blank save could record 0–0, which §9.3 says never appears.
- **Change to the design:**
  - Either render W2a-6's `totals-score-fields` or `sets-score-fields` in the score block for recorded games (they are already mobile layouts), or state that Add Score keeps the table form until W2c and list the 320 px scroll as a known gap.
  - Either way, verify and state what the form shows initially when `scoreRecorded` is false.
  - Add a test that saving with all inputs blank is refused with `scoreIncomplete`.

---

## Consider

**C1. Title Case and person (§14, §16).**
- **The rules:** "Title Case for headings/buttons (Chicago style)"; "Second person; avoid first person".
- **Headings:** the requirement chose sentence-case questions ("What did you play?", "Final score"), and it wins for the questions. "Final score" is a label rather than a question, so make it "Final Score" for consistency with the buttons.
- **The guest option:** treat 'Add “{name}” as a Guest' as a button label.
- **First person:** "Remove Me" and "I didn't play in this game" come from the requirement and stay.
- **Back control:** use "Back to Create Game", not "Back" (M2).

**C2. `<time>` and time zones (§5.1, §9.3, cards).**
- **The rule:** "Dates/times: use `Intl.DateTimeFormat`".
- **`dateTime` values:** wrap card dates in `<time>` as well. Use `dateTime="2026-11-22"` for date-only games and the ISO instant for timed ones.
- **Time-zone name:** on timed games, add `timeZoneName: "short"` to the hero style when the viewer's zone differs from the zone the game was logged in, or always. Otherwise a link viewer abroad sees an unlabelled local time.

**C3. Capital letters for guest names (§8.1).**
- **The issue:** `autoCapitalize="none"` makes phones type guest names in lower case.
- **The fix:** search is case-insensitive (trigram), so `autoCapitalize="words"` keeps usernames searchable and capitalises guests. That meets X3's intent ("don't auto-capitalise … usernames"). Ask the owner.

**C4. Avatar initials in accessible names (§8.1, chips).**
- **The issue:** `UserAvatar` renders `AvatarFallback` initials as text, so an option reads "DL Dev Lee @dev".
- **The fix:** wrap avatars in `aria-hidden="true"` in options and chips.

**C5. The "You" chip (§7.1).**
- **The issue:** the chip's remove control would read "Remove You".
- **The fix:** either give the self chip no remove control (the "I didn't play" checkbox does that job), or label it "Remove yourself".

**C6. Choice page links (§2).**
- **The rule:** "Buttons/links need `hover:` state".
- **Link name:** the title is the link's name, and the description is attached with `aria-describedby`, so a links list doesn't read two sentences.
- **States:** give each card a `hover:` state as well as the X16 focus ring.
- **Headings:** consider an H2 per card title for heading navigation.

**C7. Safe areas (§7.1 item 8).**
- **The rule:** "Full-bleed layouts need `env(safe-area-inset-*)`".
- **The issue:** `env(safe-area-inset-bottom)` is 0 unless the viewport has `viewport-fit=cover`, and the layout's `viewport` export sets only `themeColor`. The same applies to the existing tab bar and to the toast viewport (`bottom-4`, no inset).
- **The fix:** verify on an iPhone. If the home indicator overlaps, add `viewportFit: "cover"` in the layout with insets on every fixed or sticky bottom element. That is an app-wide change, so a separate pull request.
- **Tailwind v4 syntax:** `theme(spacing.3)` is a v3 form. Use `--spacing(3)`, which the codebase already uses.

**C8. Separators and non-breaking spaces.**
- **The rule:** "Non-breaking spaces".
- **Separators:** mark "·" separators `aria-hidden`.
- **Non-breaking spaces:** use ` ` in "Side 1", "Team 1", "Set 1" and "Game 1", so the numeral never wraps alone in a narrow chip or legend.

**C9. Error count (§7.4).**
- **The idea:** when two or more errors exist, the form `Alert` opens with a count (S4). The guideline does not require a summary, but it helps on a long page.

**C10. Visibility radios (§7.1 item 7, §10.4).**
- **Descriptions:** `VisibilityRadioGroup` puts each description inside the label, so each radio's name is long. Move the description out and tie it with `aria-describedby`.
- **Rotation warning:** make it `role="status"`, not `alert`.

**C11. Add Players initial focus on phones (§8.5).**
- **The rule:** "`autoFocus` sparingly—desktop only … avoid on mobile".
- **The issue:** Base UI focuses the search when the dialog opens, which raises the keyboard at once.
- **The fix:** on `(pointer: coarse)`, pass `initialFocus` to the dialog title (`tabIndex={-1}`).

**C12. `transition-all` (out of W2a's scope).**
- **The rule:** this is a listed anti-pattern.
- **Where it occurs:** `button-variants.ts` and `badge.tsx` already use it, and every new button inherits it.
- **The fix:** a separate cleanup changing it to `transition-[color,background-color,border-color,box-shadow,transform]`.

**C13. Loading (§3 `log/loading.tsx`, §7.2).**
- **Layout shift:** give the score-fields `Skeleton` the height of the loaded fields, to avoid layout shift.
- **Status:** `loading.tsx` gets a visually hidden "Loading…" with `role="status"`.

**C14. Source of truth for copy.**
- **The issue:** §7.4, §8 and §11 quote strings with straight apostrophes. §14 has curly ones.
- **The fix:** say in §7.4 that §14 is the source of truth, so implementers don't copy the straight forms.

**C15. Input attributes.**
- **The rule:** "Inputs need `autocomplete` and meaningful `name`".
- **The fix:** give every input a `name` (`date`, `time`, `side-1-name`, `side-2-name`, `caption`, `set-1-side-1`, …), and `aria-required` on the sport radio group.

**C16. Native share (§6).**
- **The idea:** on coarse pointers where `navigator.share` exists, show **Share** next to Copy Link. It is the phone-native path and avoids clipboard permissions (M6).

**C17. Sport grid breakpoint (§7.1).**
- **The issue:** Tailwind has no 360 px breakpoint, so the classes need stating.
- **The fix:** state them as `grid-cols-2 min-[360px]:grid-cols-3`.

**C18. Media empty copy (§12).**
- **The issue:** the existing media empty state reads "No media yet". §14 of the requirements asks for "No photos or videos yet" with **Add Photos & Videos**.
- **The fix:** D7 defers the panel. Either change the existing key in W2a-1 or list the mismatch in §17.

**C19. Blur-validation timing (§7.2).**
- **The issue:** with an `onBlur` validator, tabbing past the empty revealed Time field shows "Enter a time." before the user has done anything.
- **The fix:** run blur validation only when the field is dirty.

**C20. Guest count label.**
- **The fix:** when W2b adds "Guest · {n} games", use `{count, plural, …}` as §16 does. Numerals, not words, are already planned.

---

## Checked and found compliant

- **Combobox pattern (X4):**
  - Base UI's combobox is an ARIA 1.2 combobox with `aria-activedescendant` (`virtual: true` in `AriaCombobox.js`), arrow keys, Enter and Escape.
  - Disabled items stay reachable by the arrow keys (`disabledIndices` is empty and items are `focusableWhenDisabled`), so the P14 "{name} removed themselves from this game." option and the over-length guest option are read to screen-reader users as designed.
- **Live regions under dialogs:**
  - The Base UI toast viewport is `role="region" aria-live="polite"`.
  - `markOthers` spares `[aria-live]` elements when a modal opens, so toasts are still announced while a dialog is open (see S8 for what is wrong visually).
- **Dialogs (X7):** Base UI `Dialog` and `AlertDialog` are modal by default. They trap focus, close on Escape, lock scroll and hide the rest of the page from assistive technology. The titles render as headings with `aria-labelledby`.
- **Forms:**
  - No paste blocking anywhere.
  - Score inputs are `type="text" inputMode="numeric" pattern="[0-9]*"`, which avoids the `type="number"` wheel and spinner problems.
  - `autoComplete="off"` on non-auth fields, and `spellCheck={false}`, `autoCorrect="off"` and a neutral `name` on the search.
  - Visible labels on every field; `noValidate` with custom messages; entries kept on every error; "Saving…" with an ellipsis.
  - The ref plus `useTransition` double-submit guard; idempotent retry with one `requestId`; the Save button is not disabled for validity.
  - Placeholders end with "…" and show an example.
- **Focus:**
  - No `autoFocus` (X15). Focus goes to the H1 on entry.
  - Focus goes to the time input only after an explicit Add Time.
  - `focus-visible` rings are specified for the custom radio cards, choice cards, chips and combobox items (X16).
  - Every shadcn primitive used (`Button`, `Input`, `Textarea`, `RadioGroupItem`, `Checkbox`) has a `focus-visible:ring-3` replacement for its `outline-none`.
- **Links and buttons:**
  - The `/game` choices are links, with neither preselected (E1).
  - Copy Link, Add Score, Remove Me and Swap Sides are buttons.
  - Icon-only controls get "Remove {name}" labels, which also fixes the team-card roster row that lacked the name.
  - The guard lets modified clicks, `target` and `download` through, which keeps Cmd/Ctrl-click and middle-click.
- **Unsaved changes:** `beforeunload` plus a router guard is exactly what the guideline asks for. Intercepting browser Back with a confirmation is acceptable under it (gaps in S9).
- **Dates:**
  - All formatting goes through next-intl's `Intl`-backed formatter.
  - Date-only games format with `timeZone: "UTC"`, so they never show a made-up time (L3, A6).
  - The time-zone cookie gives the server and client the same zone, which avoids hydration mismatches.
  - `today` comes from the server with the same zone.
  - Relative time is suppressed for date-only games (A3).
- **Colour and theme:**
  - "Guest", "Final", "Former player" and "Recorded by" are text, not colour (X10).
  - Measured from the tokens in `globals.css`: `--muted-foreground` on `--background` is about 6.6:1 (light) and 6.8:1 (dark); `secondary` badge text is about 11.9:1.
  - Dark mode: the html element carries `color-scheme: light dark`, next-themes' default `enableColorScheme` sets the resolved scheme for native date and time pickers, and `themeColor` is set per scheme.
- **Mobile:**
  - Zoom is never disabled; Next's default viewport has no `maximum-scale`.
  - Inputs use `text-base md:text-sm`, so iOS does not zoom on focus.
  - The 320 px `scrollWidth` assertion is in the Playwright plan.
  - Score sets stack vertically in the flow.
- **Content:**
  - New strings use curly quotes, "…" and numerals ("2 years", "50 characters").
  - Rate-limit minutes use ICU plurals.
  - Buttons are Title Case.
  - The T3, C3 and Discard wording matches requirements §16.
  - Empty states are specified for rosters, score, stats and search.
- **Performance:** a side holds at most 50 players, so no list needs virtualisation. Score fields are dynamically imported with a skeleton.
- **Structure:** one H1 per page, an H2 per question on the log page, and the skip link already in the layout.
