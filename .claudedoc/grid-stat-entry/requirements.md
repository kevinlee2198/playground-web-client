# Whole-Team Stat Entry in a Grid — Requirements

**Date:** 2026-12-21
**Status:** Draft. The owner's decisions in §2 are binding. Everything else is the product recommendation. Points the owner may want to overturn are listed in §20 with what changes if they do.
**Scope:** What people see, what they can do, and what must be true afterwards. How it is built is left to the design step.

---

## 1. What we're building

Today each player's stats are edited one at a time. The scorekeeper finds the player's row, presses the pencil button, fills in a dialog, saves, closes it, and starts again with the next player. Entering one rebound for five players takes five dialogs. During a game, nobody can keep up like that.

Today, people watching a game see new stats appear without reloading only in basketball. In the other sports, the numbers stay as they were when the page opened.

This feature changes both:

1. **One grid per team.** The stats table becomes the place where stats are entered. Click a cell, type a number, press Tab, and the next cell is ready. Changes save on their own as the person moves on.
2. **Live for every sport.** When anyone saves stats, everyone looking at the game sees the numbers change, in all ten stat categories.
3. **Rolling numbers.** A number that changes because of a live update rolls to its new value, digit by digit, in stat cells and in the game score. The cell a person is typing in never changes under them.

---

## 2. Decisions

### 2.1 Settled by the owner (binding)

| # | Decision |
|---|---|
| O1 | A whole team's stats are entered in one grid: click a cell, type a number, Tab to the next cell. |
| O2 | The feel of editing is benchmarked against a well-known data grid's cell editing (click and type, Tab through cells). The grid is built on the app's own shared stats table, not on that product. |
| O3 | Live updates are part of the feature, for every sport's stats, not only basketball. |
| O4 | Numbers that change through a live update roll to their new value, in stat cells and in the game score. Never in the cell a person is typing in. No animation for people who ask their device for reduced motion. |
| O5 | Describe the best product, not a first version. Nothing that belongs in the experience is pushed to a later phase. |

### 2.2 The ten stat categories

Basketball; pickleball; tennis; volleyball; baseball batting, pitching and fielding; football offence, defence and special teams. Every requirement below applies to all ten unless it says otherwise.

---

## 3. Who uses this and when

**Maya, the courtside scorekeeper.** Keeps the book for her team's Thursday basketball game on a laptop at the scorer's table. Plays happen every few seconds. She needs to add one to a player's rebounds without looking away from the court for long, and she never wants a dialog in her way.

**Jordan, entering afterwards from paper.** Coached a baseball game. Has a paper scoresheet with 11 batters and 3 pitchers. Sits down that evening and types it all in, row by row, as fast as he can read it.

**Priya, reporting her own line.** Played in a self-report pickleball game. She can change only her own stats. She wants to find her row quickly and not wonder why she can't type in other people's rows.

**Sam, the spectator.** Couldn't make the game. Has it open on his phone. Wants to see points and rebounds tick up as they happen, and to notice which numbers just changed.

**Two scorekeepers at once.** In a football game, one person keeps offence and another keeps defence, on two devices. They must not overwrite each other.

---

## 4. Where the grid is and who may edit

- **R1.** The grid replaces today's stats table on the game page. There is one grid per team. In singles and other games without teams, there is one grid for everyone, as today.
- **R2.** There is no separate "edit mode" to switch on. For a person who may enter stats, the cells they may change are editable directly. For everyone else, the same grid is read-only.
- **R3.** A row is editable for a person only when all of these are true:
  - the game is in progress or complete; or it is scheduled and a result has been reported for it; or it is finalized and the person runs the game (owner, editor, group or league admin). A cancelled or forfeited game is never editable;
  - the game's league or group is not archived;
  - the person may enter stats for anyone in this game (the game's owner and editors, group or league admins, and, in an "open" stat entry game, every player), **or** the row is the person's own and the game lets players report their own stats.
- **R4.** The page never offers to edit a cell that the server would refuse to save. Editability follows the same rules the server applies.
- **R5.** For a person who may enter stats for anyone, each team's grid is open (not collapsed) by default while the game is in progress or complete. Today it opens by default only once the game is complete.
- **R6.** In baseball and football, every stat section (batting, pitching, fielding; offence, defence, special teams) is shown to a person who may enter stats, even when it has no stats yet. Spectators see only the sections that have stats, as today.
- **R7.** People who are not signed in, and people who may not enter stats, see the read-only grid with live updates (§12), where the server allows them to receive live updates.

---

## 5. What the grid shows

### 5.1 Columns

- **R8.** Every stat that can be entered has a column, in every category. Today some entered stats are not shown at all (for example basketball's offensive and defensive rebounds and two-pointers, and football's rushing attempts and receptions). These become visible to everyone. See §20 Q1.
- **R9.** Stats the app or server works out from other stats (for example basketball points, total rebounds, field goals and every percentage; volleyball points and hitting percentage; football total tackles, completion percentage, field-goal percentage and punt average; baseball batting average, ERA and fielding percentage; every tennis percentage) are shown but cannot be typed into. They look different from editable cells, so nobody tries to type there. They are not a dead end for the keyboard (see R27).
- **R10.** Every column header shows the short label used today (PTS, REB, 3PT…). The full name of the stat ("Points", "Rebounds", "Three-pointers") is available on hover, on long-press on touch, when the header has keyboard focus, and to screen readers. It is never available on hover alone.
- **R11.** Column order puts each category's headline stats first, as today. Entered stats sit next to the worked-out stats they feed (for example offensive and defensive rebounds next to total rebounds), so a scorekeeper reads one area of the grid.
- **R12.** The player's name and picture stay pinned at the left while the grid scrolls sideways. The header row stays visible while a tall grid scrolls down.
- **R104.** Numbers in the grid and in the game score use digits of equal width and line up digit under digit in each column, so values are easy to compare and nothing shifts sideways when a value changes.
- **R105.** A player name too long for the pinned column is shortened with "…". The full name shows on hover, on keyboard focus and on long-press, and screen readers always read it whole. The player's picture is not read out separately, since the name already is. The picture keeps its space while it loads, so rows never shift.

### 5.2 Made/attempted pairs ("3/5")

- **R13.** A made/attempted stat (for example free throws, completions, first serves in) still reads as one "3/5" cell. In an editable row, each number in it is its own target: "3" and "5" can each be focused, typed over and cleared on their own.
- **R14.** Tab moves from "made" to "attempted" inside the pair, then on to the next column.
- **R15.** While typing in the "made" part, typing "/" moves straight to the "attempted" part. Typing "4/7" in one go therefore enters both numbers.
- **R16.** When only one side has a value, the empty side shows as empty in an editable row (not as 0), so the person can see it was never entered. Read-only rows keep today's display.

### 5.3 Yes/no stats

- **R17.** Yes/no stats (baseball pitching win, loss and save) show a tick for yes and nothing for no, as today. In an editable row, Space, Enter or a click switches the value and saves it. Typing "y" sets yes and "n" sets no.

### 5.4 Rows

- **R18.** For a person who may enter stats for anyone, every player on the team who has an account appears as a row, including players with no stats yet. A row with no stats shows empty cells. Typing the first value creates that player's stats. Today's "Select user… / Add stats" picker goes away.
- **R120.** A player hidden from the viewer by a block (either direction) has no stat line for that viewer, in the first load and in live updates alike, and the player's name and numbers are never sent to that viewer's browser.
- **R19.** In baseball and football, every player appears in every section for such a person (for example every player appears under pitching, even if only two pitched). See §20 Q5.
- **R20.** Spectators see only players who have at least one recorded stat in that section. A row whose values have all been cleared counts as having no stats.
- **R21.** Players without an account (guests) cannot have stats, as today. They do not appear in the grid. The grid does not pretend otherwise; see §17.
- **R106.** A grid with no rows never shows an empty table. It says why in a short sentence: "No stats yet" for people watching. For a person who may enter stats, when none of the team's players has an account, it says that stats can be kept only for players with an account, and that guests need one first (R21).
- **R107.** The grid stays quick with the largest rosters, for example a football team of 60 players listed in all three sections. Scrolling, moving between cells, typing and live updates never stutter. Page Down, Ctrl+End and Tab reach every row, and moving to a row brings it into view at once.

### 5.5 Sorting

- **R22.** Sorting by the headline columns works as today (click the header; the arrow shows the direction). Sort headers can also be reached and used from the keyboard: Up from the first row reaches the header row, where Enter or Space sorts. Screen readers hear which column the grid is sorted by and in which direction, not only the arrow. See §20 Q12.
- **R23.** While a person is entering stats in a grid (they have a cell focused or a change not yet saved), rows in that grid never move because values change. A row the person is typing in must not jump away. The order updates once they leave the grid, or straight away if they click a sort header.
- **R24.** For a spectator, rows re-order when live updates change the sorted stat. Rows glide to their new place rather than jumping, except under reduced motion, where they move instantly. If the order changes again mid-glide, rows head straight for the newest order. While a spectator has a cell selected with the keyboard, the order holds still, as it does for someone entering stats (R23); it catches up when the selection leaves the grid.

---

## 6. Entering values

### 6.1 How a cell behaves

A cell is either **not focused**, **focused** (outlined, ready: typing replaces the value) or **editing** (a text cursor is in it).

- **R25.** One click on an editable cell focuses it. Typing a digit then replaces the value. A second click, a double-click, Enter or F2 starts editing with the current value kept and the cursor at the end.
- **R26.** On touch, one tap on an editable cell starts editing straight away and brings up the number keyboard (§6.5, R112). A tap on an editable yes/no cell switches it instead, without bringing up a keyboard.
- **R27.** Read-only cells (worked-out stats, other players' rows for a self-reporter, every cell in a read-only grid) can be focused with the arrow keys so they can be read, but typing in them does nothing and they show no editing cursor. Tab skips them. In a grid with no editable cells, Tab stops once on the grid (on the last cell the person was on, or else the first cell) and the next Tab leaves it, so keyboard users can still reach and read it.
- **R108.** With a mouse, hovering over an editable cell highlights it, so it is clear it can be clicked. Read-only cells get no such highlight (R70). The focused cell and the cell being edited each look clearly different from a hovered cell and from each other, and not only by colour.
- **R109.** Opening the game page never puts focus in a cell or brings up the on-screen keyboard by itself. The same holds when a grid becomes editable while the page is open (for example, the results are reopened).

### 6.2 Keyboard

- **R28.** The keys behave as follows.

| Key | Focused cell (not editing) | Editing |
|---|---|---|
| A digit (or "-" / "." where allowed, §6.3) | Starts editing, replacing the value with what was typed | Types it |
| Enter | Starts editing, keeping the value | Saves and moves down to the same stat for the next player. On the last row, saves and stays |
| Shift+Enter | Starts editing, keeping the value | Saves and moves up |
| Tab | Moves to the next editable cell (right, then on to the next row) | Saves and moves to the next editable cell |
| Shift+Tab | Moves to the previous editable cell | Saves and moves to the previous editable cell |
| Arrow keys | Move one cell in that direction, read-only cells included | Up/Down: save and move. Left/Right: move the cursor inside the number |
| Escape | Leaves the grid's cell-by-cell movement (R29) | Cancels: the cell goes back to the value it had before editing began |
| Delete / Backspace | Clears the value and saves it as "not recorded" | Deletes characters |
| F2 | Starts editing, keeping the value | — |
| "+" / "-" | Adds or takes away 1 and saves (where "-" is not a minus sign, R33) | Types it where allowed |
| Home / End | First / last cell of the row | Cursor to start / end of the number |
| Ctrl+Home / Ctrl+End | First / last cell of the grid | — |
| Page Up / Page Down | Up / down one screenful of rows | — |
| Space | Switches a yes/no cell | — |
| Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z | Undo / redo (§7.5) | Undo typing inside the cell |
| Ctrl/Cmd+C, Ctrl/Cmd+V | Copy the cell / paste (R37) | Normal copy and paste of text |

- **R29.** A keyboard user can always leave a grid in at most two key presses without tabbing through every cell: Escape on a focused cell, then Tab, moves focus past the grid. Tab from the last editable cell also leaves the grid. When focus comes back into the grid, it returns to the last cell the person was on.
- **R30.** Moving to a cell that is off screen scrolls it into view. A focused cell is never hidden behind the pinned name column, the header row, the site's top bar, the touch entry bar (R42) or the on-screen keyboard.

### 6.3 What may be typed

- **R31.** Only numbers can be entered. The exceptions are "/" inside a pair (R15) and "y"/"n" in yes/no cells (R17). While editing, a character that cannot be part of the value is not added, but the key press is never lost without a word: a short hint appears next to the cell saying what it accepts (for example "Whole numbers from 0 to 999"). On a focused cell that is not being edited, such keys do nothing.
- **R32.** Counts are whole numbers from 0 to 999.
- **R33.** Yardage stats that can go backwards in football (passing, rushing and receiving yards, and interception, fumble, punt and kick return yards) also accept negative whole numbers down to −99. Sack yards lost, punt yards and the "longest" stats are 0 or more.
- **R34.** Innings pitched accept a whole number, or a whole number followed by ".1" or ".2" (one or two outs), as baseball scorers write it. "6.3" is refused with a message saying outs are written as .1 and .2.
- **R35.** An empty cell means "not recorded" and shows "-" in read-only rows. Typing 0 records zero. The two are never confused.
- **R36.** Typing over a value never adds to it: the typed number is the new value. Adding is done with "+" (R28) or the touch buttons (R43).
- **R37.** Pasting is never blocked. Pasting a single number into a focused or editing cell enters it; spaces and line breaks around it are ignored. Pasting a block of numbers copied from a spreadsheet fills cells to the right and below, starting at the focused cell, in the grid's column order, skipping read-only columns. Anything that is not an allowed number, and anything that would land outside the rows the person may edit, is not entered, and the person is told how many values were skipped and why (for example "2 values skipped: not whole numbers").
- **R110.** A number outside the allowed range (R32, R33) is not cut short or blocked. It stays in the cell, is marked as an error with a message giving the range ("Rebounds must be from 0 to 999"), and is not saved until it is fixed, as in R39.
- **R111.** Scrolling with a mouse wheel or trackpad over a cell scrolls the grid or the page; it never changes the value. Cells show no up/down arrows. Cells never offer the browser's saved-form suggestions or password manager prompts, and never underline or autocorrect what is typed.

### 6.4 Rules between stats

- **R38.** These combinations are refused because they cannot happen:
  - **made more than attempted**, in every made/attempted pair (basketball two-pointers, three-pointers, free throws; football completions, field goals, extra points; tennis first serves in, first- and second-serve points won, break points, return points);
  - volleyball kills plus attack errors more than attack attempts;
  - baseball hits more than at-bats; doubles plus triples plus home runs more than hits;
  - earned runs more than runs allowed;
  - football fumbles lost more than fumbles; receptions more than targets;
  - a pitcher with more than one of win, loss and save.
- **R39.** When a rule is broken, the cell just entered keeps the typed number, is marked as an error, and is not saved. The message names the rule and the limit, for example "Made can't be more than attempted (5)". It appears right next to the cell whenever the cell is focused, and is never cut off by the edge of the grid or a narrow column. The cell stays marked after the person moves on. Other cells and other rows keep saving normally.
- **R40.** The error clears, and the value saves, as soon as the person fixes either side (for example raising attempted to 6). The app never changes the other number by itself. See §20 Q3.

### 6.5 Small screens and touch

- **R41.** On narrow screens the grid scrolls sideways with the name column pinned, as today. Cells are at least 44 px tall on touch devices so each can be tapped on its own. Only the grid scrolls sideways; the page around it never does.
- **R42.** While a cell is being edited on touch, an entry bar sits just above the on-screen keyboard. It shows the player's name, the stat's full name, the value being typed, any rule error, "not saved" or "not confirmed yet" message for that cell (R39, R55), and buttons for previous cell, next cell and done. The cell being edited stays visible above the keyboard. The entry bar stays clear of the phone's notch and rounded corners.
- **R43.** The entry bar also has large "−1" and "+1" buttons that change the value and save it immediately, so a scorekeeper on a phone can tally plays without typing.
- **R44.** The on-screen keyboard's own "next" key moves to the next editable cell, the same as Tab.
- **R112.** On touch, the keyboard that comes up fits the stat: a number pad for counts, one with a decimal point for innings pitched, and, for yardage that can go backwards (R33), a way to type a minus sign. If the phone's number pad has no minus key, the entry bar has a "±" button that switches the sign.
- **R113.** On touch, taps respond at once, with no delay while the phone waits for a second tap. Tapping into a cell never zooms the page in by itself, and people can still pinch to zoom. Swiping sideways in the grid scrolls the grid; reaching its edge never sends the browser back a page.

---

## 7. Saving

### 7.1 When changes save

- **R45.** There is no Save button. A value saves when the person leaves the cell: Enter, Tab, arrow keys, clicking or tapping elsewhere, the entry bar's next/done, "+"/"−", Delete, a yes/no switch or a paste.
- **R46.** Only the values the person changed are sent. A save never rewrites stats the person did not touch, so two people working on different stats of the same player never overwrite each other.
- **R47.** Saving never stops the person from moving on. They can keep typing in the next cells while earlier changes are still saving.
- **R48.** Typing feels instant on a full team: no visible delay between a key press and the digit appearing, or between Tab and the next cell being ready.
- **R49.** Worked-out stats (R9) in the row update as soon as the change is saved, so the scorekeeper sees points go up after entering a made three.

### 7.2 What the person sees while saving

- **R50.** Each grid has one status line under its title. It says "Saving…" while changes are on their way, "All changes saved" once they arrive, and, with a Retry button, how many changes are not saved or not confirmed yet (R53). It does not flash for every keystroke.
- **R51.** A cell whose change is still on its way shows a small, quiet marker. A cell whose change failed shows an error marker. Both markers use a shape, not only a colour.
- **R114.** When anything is not saved or not confirmed yet, the status line lets the person jump straight to the first such cell. Pressing it again goes to the next one. This works from the keyboard and on touch.
- **R52.** No pop-up message appears for each save. Pop-up messages are kept for problems the person must act on that are not tied to one cell (for example "The game's results are now final").

### 7.3 When saving fails

- **R53.** If a save does not go through, the typed values stay in their cells and nothing the person typed is lost. The cells are marked "not saved" only when the app is certain of it. When it cannot know, for example because the connection was lost while saving, they are marked "not confirmed yet" and the grid keeps trying until it knows. Trying again never counts a change twice.
- **R54.** If the failure is because the connection dropped, the app tries again by itself when the connection returns. The person can also press Retry.
- **R55.** Focusing such a cell explains in plain words what happened and what comes next: "We don't know yet whether this was saved. Trying again…" when it is not confirmed yet; "Not saved." with the reason when that is certain.
- **R121.** If the person has to sign in again while they are working, the page stays as it is, with every value they typed, including those not saved or not confirmed yet. A message asks them to sign in, and pressing it opens the sign-in in a separate window. Once they are signed in again, the grid carries on saving by itself.
- **R56.** If the person lost the right to edit while they were working (the game was finalized or cancelled, their editor role was removed, the league or group was archived), the grid turns read-only at once. A message says why and how many of their changes were not saved. The unsaved values are not silently thrown away: they stay visible, marked "not saved", until the person dismisses the message. Where there is something the person can do, the message says so (for example, reopening the results, for a person who may do that).

### 7.4 Leaving with unsaved work

- **R57.** If the person tries to leave the page, close the tab or go to another page while any change is still saving, is not saved, is not confirmed yet, or breaks a rule, the app asks first. Within the app, the question reads "You have changes that aren't saved or aren't confirmed yet. Leave anyway?" with the buttons "Leave Page" and "Keep Editing". When closing the tab or reloading, the browser shows its own warning, whose wording the app cannot choose. If everything is saved, nothing is asked.
- **R58.** Collapsing a team's grid does not lose or cancel anything. Changes still save in the background.

### 7.5 Undo

- **R59.** Ctrl/Cmd+Z undoes the person's last saved change in the grid and saves the old value back. Undo can be pressed repeatedly to walk back through every change the person made on this visit. Ctrl/Cmd+Shift+Z (and Ctrl+Y) redoes.
- **R60.** After each change, the status line offers an "Undo" button for a few seconds, for touch users and people who don't know the shortcut.
- **R61.** Undo only ever reverses the person's own changes. Undoing a "+1" or "−1" takes away exactly the person's own step and leaves everyone else's changes in place. It works whatever others have done since, with one exception: if someone has lowered the number so far that taking the step away would put it out of range, the undo is refused and says the value is out of range. Undoing a typed number does not overwrite someone else: if someone has changed that cell since, it says "Can't undo: Sam changed this since" (or "someone else" if the name isn't known) and moves on to the next item. This holds even when the other change landed a moment ago.
- **R62.** Undoing a paste undoes the whole paste in one step.

---

## 8. Two people entering at once

- **R63.** Two people may enter stats in the same game at the same time, in the same grid, on different devices. Each sees the other's changes arrive live (§12).
- **R64.** When both change the same cell: "+1" and "−1" always add to whatever the number is now, so two people tallying the same number at the same moment both count. A number typed in replaces the old one, and the one saved last wins. Within a few seconds everyone sees the same final value.
- **R65.** If a live change arrives for the cell a person is typing in, their typing is left alone. The cell shows a small note under it, "Sam changed this to 7" (or "Changed to 7 by someone else"). If they finish their edit, their value is saved and wins. If they press Escape, the cell takes the new value.
- **R66.** If a live change arrives for a cell whose own change is still saving, the person's value stays on screen until their save completes, then the cell shows whatever the server holds.
- **R67.** A live change arriving for any other cell of the row the person is in updates that cell normally, with the rolling animation.

---

## 9. People who report only their own stats

- **R68.** A person who may report only their own stats sees their own row first in each grid and section, labelled "You", whether or not they have stats yet. All other rows are read-only and appear only if they have stats (as for spectators, R20).
- **R69.** Their own row behaves exactly like any editable row. Tab and Enter move only within their own row; they never land in another player's row.
- **R70.** Read-only rows give no hint that they could be typed in (no editing cursor, no hover state that suggests editing). Focusing one with the arrow keys is allowed for reading. Trying to type there does nothing, and a short hint near the grid explains "You can change only your own stats in this game."

---

## 10. Read-only games

- **R71.** A finalized game shows every grid read-only to everyone except the people who run the game (owner, editors, group or league admins), who can still correct stat lines without reopening the result. Players' own reports and open entry close when the result is final, and come back if the results are unfinalized.
- **R72.** A game whose league or group is archived shows every grid read-only to everyone, with today's archived notice.
- **R73.** A game shows its stats section when it has stats or when the viewer may enter stats. Stats that exist are always shown, read-only where they can't be changed, whatever the game's status (scheduled, cancelled or forfeited included). A game with no stats and no way to enter them shows no stats section.
- **R74.** When a game becomes read-only while people have the page open (finalized, cancelled, archived, or its reported result is disputed), every grid turns read-only at once for those who lose the right to edit, with the handling in R56 for anyone who was typing.

---

## 11. The per-player dialogs

- **R75.** The per-player edit dialogs and the pencil buttons are removed. Every stat they could change can be changed in the grid, and the grid covers touch (§6.5).
- **R76.** Nothing a dialog could do is lost: every stat in every dialog has a column (R8), and the dialogs' one validation rule set (basketball made ≤ attempted) is replaced by the full set in R38, applied to every sport.

---

## 12. Live updates and rolling numbers

### 12.1 What updates

- **R77.** Whenever anyone saves stats, in any of the ten categories, everyone with the game open sees the new values without reloading: stat cells, worked-out stats, new rows (a player's first stats) and sort order (R23, R24).
- **R78.** The game score already updates live; it keeps doing so.
- **R79.** A change appears on other people's screens within about one second of being saved.
- **R80.** After the live connection drops and comes back, the grid catches up to the latest stats without a reload, including changes made while it was down. If the page is not live for more than a few seconds, it says "Not live. Reconnecting…", in the same words as everywhere else in the app.
- **R81.** If the page was in a background tab, returning to it shows the latest values straight away, each changed number rolling once, not replaying every change that happened while away.

### 12.2 Rolling numbers

- **R82.** A number that changes through a live update rolls to its new value: each digit that changed slides up to the new digit when the number goes up and down when it goes down. Digits that did not change stay still. A roll takes about half a second.
- **R83.** Rolling applies to stat cells (including each side of a "3/5" pair and worked-out stats such as percentages) and to every number in the game score (team scores, sets won, games in each set), in every sport.
- **R84.** In the game score, the roll replaces today's "pop" (the slight grow-and-shrink of the number). The score block's single background pulse stays.
- **R85.** The width of a number does not jump while it rolls. When the number of digits changes (9 to 10), the new digit slides in.
- **R86.** The cell a person is typing in never rolls and never changes (R65). The person's own typed value, when it saves, does not roll either. Worked-out stats in their row that change because of their save (points after a made three) do roll, because the person didn't type them. See §20 Q8.
- **R87.** If a number changes again while it is rolling, it heads straight for the newest value. It never shows a value that was never true. If the person focuses a cell or starts typing in it while it rolls, the roll ends at once on the newest value.
- **R88.** Yes/no ticks and values appearing in an empty cell fade in. They do not roll.
- **R89.** Under reduced motion, numbers change instantly with no roll, no glide, no fade and no score pulse.
- **R115.** Rolling, gliding, fading and tinting never make scrolling or typing stutter, even on a phone when many numbers change at once (another scorekeeper pasting a batting line, or returning to a background tab, R81). When the page first opens, numbers show their values at once; nothing rolls up from zero.

### 12.3 Seeing what changed

- **R90.** A cell changed by someone else is briefly tinted and the tint fades over about three seconds, so a spectator glancing back can see what just moved. Under reduced motion the tint shows and then disappears without fading.
- **R91.** For people who may enter stats, focusing or hovering over a recently changed cell shows who changed it and when ("Changed by Sam, just now"). On touch, the entry bar shows the same note for the cell being edited. The status line also notes changes from others, for example "Sam updated 3 stats". Spectators do not see who changed what. See §20 Q4.

---

## 13. Accessibility

- **R92.** Everything in this document can be done with a keyboard alone: moving, entering, clearing, switching yes/no, undo, retry and leaving the grid.
- **R93.** The grid is presented to screen readers as a grid. Each cell is announced with the player's name, the stat's full name and the value, for example "Maya Lee, Rebounds, 4". Whether the cell can be edited, is saving, or failed is announced too. Each half of a "3/5" pair is announced on its own ("Maya Lee, Free throws made, 3"). Screen readers know the grid's full size (how many players and stats) even when only part of it is on screen.
- **R94.** A short explanation of how to use the grid (type to enter, Tab and Enter to move, Escape then Tab to leave, Ctrl+Z to undo) is available to screen readers when focus enters the grid, and visible to everyone behind a small "Keyboard Shortcuts" button.
- **R95.** Saves are announced politely and in summary ("Saved"), at most once every few seconds, never interrupting the person mid-number. A failed save, a rule broken and the grid turning read-only are announced at once, naming the player and stat.
- **R96.** A live change to the cell the person is on or editing is announced politely ("Sam changed Rebounds for Maya Lee to 5"). Other live changes are announced as a short summary at most once every ten seconds ("Stats updated for Lakers"). The rolling animation is never read out digit by digit; only the final value is read.
- **R97.** Focus is always visible and never lost: after a save, a failed save, a live update, a re-sort or the grid turning read-only, focus stays on the same cell (or the same player and stat if the row moved). If the row leaves the grid (for example, someone else cleared all its values), focus moves to the same stat in the nearest row.
- **R98.** Colour is never the only signal. Errors carry an icon and text; "not saved" carries an icon; changed cells roll as well as tint, and under reduced motion, where nothing rolls, a changed cell shows a small marker for as long as its tint; editable and read-only cells differ in more than colour; the best-in-column highlight stays bold as well as coloured. All of these stay clear in both the light and the dark theme.
- **R99.** Touch targets, including each half of a "3/5" pair and the entry bar's buttons, are at least 44 by 44 px.
- **R116.** Each team's grid, and each stat section within it, has a heading naming the team (and the section), in order with the page's other headings, so screen reader users can jump between teams and sections.
- **R117.** Every button has a name that says what it does, read by screen readers even when the button shows only an icon: the entry bar's buttons ("Previous cell", "Next cell", "Done", "Add 1 to Rebounds"), Retry, Undo, the keyboard shortcuts button and each sort header ("Sort by Points").

---

## 14. Text and translation

- **R100.** Every new piece of text has a translation entry: the status line messages, every error and rule message, the "You" label, the self-report hint, the entry bar, the keyboard shortcuts help, the "changed by" notes, the leave-page question and the screen reader announcements.
- **R101.** Every stat in every category gets a full name in the translations (for R10 and R93), not only its short label.
- **R102.** Today's hard-coded English messages in the basketball dialog ("3PT made cannot exceed attempted" and others) are not carried over; the new rule messages replace them in the translations.
- **R103.** Numbers, percentages and decimals are shown in the reader's locale format, as today. Typing accepts the locale's decimal separator for innings pitched. Times such as "just now" or "2 minutes ago" (R91) follow the reader's language too.
- **R118.** All new text follows the app's writing style: the "…" character rather than three dots, curly quotes and apostrophes, a true minus sign for negative numbers (typing the ordinary hyphen key still enters one), numerals for counts ("3 stats", not "three stats"), Title Case on buttons, active voice addressed to the reader, and error messages that say what to do next.
- **R119.** Player and team names are left as written when a browser translates the page automatically.

---

## 15. Matching the benchmark

The owner's benchmark is a well-known data grid's cell editing. What it does well, and what we take or leave:

**Taken**
- A cell is focused before it is edited; typing on a focused cell replaces the value (R25, R28).
- Enter, F2 and double-click start editing; Escape cancels; Enter saves and moves down; Tab saves and moves right (R28).
- Arrow keys, Home/End, Ctrl+Home/End and Page Up/Down move around (R28).
- Read-only cells can be focused but not edited (R27).
- A change saves when the cell is left, and a failed save is shown on the cell (R45, R51).
- Rule errors shown on the cell, without throwing the typed value away (R39).
- Pasting a block from a spreadsheet (R37).

**Added beyond the benchmark** (because a scorekeeper needs them)
- "+" / "-" and the touch +1 / −1 buttons for tallying (R28, R43).
- Undo and redo (§7.5).
- Live changes from other people, rolling numbers, and the protection of the cell being typed in (§8, §12).
- A touch entry bar (R42).

**Left out**
- Editing a whole row at once with its own Save and Cancel buttons: slower than cell-by-cell for scorekeeping.
- Dragging to select a range of cells, and dragging a corner to fill: little use for per-game stats, and hard to do well on touch and by keyboard.
- Column menus, filters, hiding, reordering and resizing columns: the columns are fixed per sport and short labels are explained (R10).
- Row checkboxes, grouping, paging and export.

---

## 16. Success measures

A person watching someone use the feature could check each of these:

- **S1.** A scorekeeper enters one rebound for each of five players without touching the mouse and without any dialog, in under 15 seconds.
- **S2.** Someone copies a 10-player batting line from a paper sheet into the grid in under 3 minutes, using only the keyboard.
- **S3.** A spectator on a second device sees each saved number change, rolling, within about one second, in every sport.
- **S4.** Two people entering stats for the same team at the same time end with both of their changes kept, and both screens show the same numbers.
- **S5.** A person typing in a cell when someone else changes that same cell keeps what they were typing and sees the note about the other change.
- **S6.** Turning off the network mid-entry, then back on, loses no typed value; everything saves without the person retyping it.
- **S7.** A self-reporter cannot put a cursor in anyone's row but their own.
- **S8.** With reduced motion turned on, no number rolls or glides.
- **S9.** A screen reader user enters three stats for a player and hears each cell's player, stat and value, and hears about a failed save.
- **S10.** On a phone, a scorekeeper adds 1 to a player's points with two taps.

---

## 17. Out of scope

- **Leaderboards and season totals.** A separate piece of work.
- **Working out the game score from players' stats.** The game score stays separate from player stats, entered as today. See §20 Q9.
- **Stats for players without an account (guests).** The server can hold stats only for players with accounts.
- **Deleting a player's stats completely.** A person can clear every value, which counts as no stats (R20); there is no separate delete.
- **Play-by-play logging** (recording each play with a time, and building totals from plays).
- **Live updates on game cards in lists and feeds.** As before, only the game page updates live.
- **Changing who may enter stats, or the game's stat entry mode.** The current rules are used as they are.
- **A different layout for small screens** (cards instead of a table). The table scrolls sideways with the entry bar (§6.5).

---

## 18. What the server supports today, and what it lacks

**Supports**
- Saving stats for one player, and for many players of a game at once, in all ten categories. Only the values sent are changed; a value can be cleared.
- Saving creates a player's stats the first time.
- Refusing saves from people who may not edit that row, for games that are not in progress or complete, and for archived leagues and groups.
- Telling the page what the viewer may do (enter stats for anyone, or only their own), the game's status and its stat entry mode.
- A live stream of game events that anyone viewing the game can receive: game started, ended, finalized and unfinalized, cancelled, result changed, score changed, players added or removed, team roster changed, and basketball stats saved.

**Lacks (needed for this feature)**
- **G1. Live stats events for nine categories.** Only basketball has a "stats saved" event. Pickleball, tennis, volleyball, the three baseball categories and the three football categories need one each (R77). This is a server change.
- **G2. Who made the change.** Live stats events do not say who saved. R61, R65 and R91 need the saver's name. Without it, the text falls back to "someone else" and R91 cannot be met.
- **G3. Server-side rules.** The server does not check any of R32–R34 or R38 (no limits, no made ≤ attempted, no innings format). A person using an old page or another client could save values the grid refuses. The same rules should be enforced by the server, with reasons the grid can show (R55).
- **G4. Catching up after a dropped connection.** The live stream does not resend missed events. R80 needs the page to fetch the latest stats again after reconnecting, which the current read operations already allow.

---

## 19. Problems found on the way (today's app)

- **F1.** In baseball and football, a section with no stats is hidden for everyone. Since today's "Add stats" picker lives inside the section, nobody can enter the first batting, pitching, fielding, offence, defence or special-teams stats from the game page. R6 fixes this.
- **F2.** For a scorekeeper, a game's stats are collapsed by default while the game is in progress. R5 fixes this.
- **F3.** In every sport except basketball, a spectator never sees new stats without reloading. R77 fixes this.
- **F4.** The basketball dialog's error messages are hard-coded in English, and no other sport checks anything. R38 and R102 fix this.
- **F5.** Several entered stats are never shown (basketball offensive/defensive rebounds and two-pointers, football rushing attempts and receptions). R8 fixes this.
- **F6.** Tennis pairs "break points converted" with "break points faced" as made/attempted. Converted break points are won on return; faced break points are on serve. They are different things, so the "3/5" and its percentage don't mean anything. This needs the owner's call, perhaps with a server change, before R38's pair rule applies to it. See §20 Q11.

---

## 20. Questions for the owner (decided)

Decided 2026-12-21: the owner accepted every recommendation below. The last column records what the other choice would have meant.

| # | Question | Recommendation (followed above) | If the owner chooses otherwise |
|---|---|---|---|
| Q1 | Should every entered stat be visible to everyone, which makes some tables wider (basketball gains OREB, DREB, 2PT; football offence gains rushing attempts and receptions)? | Yes, one set of columns for everyone (R8). | Editors and spectators see different columns; a scorekeeper sees a wider grid than what spectators read. |
| Q2 | Add "+"/"-" keys and touch +1/−1 buttons for tallying, beyond the benchmark's typing? | Yes (R28, R43). Scorekeepers tally; they don't add totals in their head. | Drop R43 and the "+"/"-" row of R28; S10 changes to typing the new total. |
| Q3 | When made would go above attempted, refuse it (R39), or raise attempted to match automatically (a made shot is also an attempt)? | Refuse and explain; never change the other number. | Typing "made" raises "attempted" when needed; R40 changes, and undo must undo both. |
| Q4 | Show who changed a number? | Yes, to people who may enter stats; not to spectators (R91). Needs G2. | Without it, drop R91 and the names in R61 and R65. |
| Q5 | In baseball and football, list every player in every section for scorekeepers, or only players with stats plus a way to add one? | Every player (R19). Empty rows sit at the bottom. | Bring back a per-section "add player" control. |
| Q6 | Should a team have at most one winning pitcher, one losing pitcher and one save? | Not enforced now; only the per-pitcher rule (R38). | Add a team rule to R38, shown as a warning or a refusal. |
| Q7 | Sensible limits: 0–999 for counts, down to −99 for yards (R32, R33)? | Yes. | Different limits per stat. |
| Q8 | Should worked-out stats in your own row roll when your own save changes them (R86)? | Yes; it confirms the save visibly. | Only changes from other people roll. |
| Q9 | Should a team's score be worked out from its players' stats (for example basketball points)? | No, out of scope; the score stays separate. | A separate feature; it would change how the score is entered for every sport. |
| Q10 | For spectators, should rows re-sort live (R24) or keep their place until reload? | Re-sort, gliding. | Rows stay put; the sort arrow shows the order may be stale. |
| Q11 | Tennis "break points converted / faced" (F6): keep, change, or split? | Split into "break points won / break point chances on return" and "break points saved / faced on serve". This needs a server change. | Keep as is; R38's pair rule should not apply to it. |
| Q12 | Should each grid's sort order be kept in the page address, so a reload or a shared link shows the same order? | No. Sorting resets on reload, as today (R22). A game page holds up to six grids, and a sort is a passing view of a live game rather than something people share. | Each grid's sort column and direction go in the page address; a reload or a shared link opens with the same order. |
