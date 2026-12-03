# Log a Game You Played — Requirements

**Date:** 2026-11-29
**Status:** Draft. The owner has accepted the direction. Items marked *default* are engineering or product defaults the owner can overturn.
**Scope:** What people see, what they can do, and what must be true afterwards. Schema, API shape, state handling and implementation are left to `design.md`.

---

## 1. What we're building

Today the app only understands a game as something that happens live: plan it, press Start, keep score, press End. Casual play rarely works like that. People play, someone films it, and later, that evening or the next day, someone wants the game on record: who played, who won, and the videos.

Recording a game after the fact today takes about 40 taps. The game is shown as "Live" to the public while it is being entered, a misleading "game has started" notification goes out, the date is replaced by the time of data entry, friends have to accept invitations before they appear, and people without accounts can't be added at all. A game that was planned in the app but never started stays "Upcoming" forever.

This feature makes **recording what happened** a normal way for a casual game to exist:

1. **Log a game you played:** an explicit choice when creating a game. It collects what happened and saves the game as already played, on the day it was played.
2. **"Did this game happen?":** a prompt on a planned game whose time has passed. It lets the organizer record the result or mark that the game didn't happen.
3. **Media as the next step:** after a logged game is saved, adding photos and videos is the primary action. Limits are stated up front, and a link fallback is offered for files that are too big.
4. **Safer live controls:** Start and End ask for confirmation. Pressing Start long after the planned time asks whether the game already happened.

### 1.1 Personas

**Dev, 29, the one who filmed it.** Plays pickup basketball on Saturdays with 6–10 friends. Two of them have accounts, the rest don't. He shot four clips on his phone. On Sunday morning he wants the game on the app with the score, the people, and the clips, in a few minutes on his phone, without bothering anyone.

**Priya, 34, the friend who got tagged.** Was in Dev's game. She did not ask to be added. She wants to know who added her and to what, see it on her profile if she likes it, take herself off if she doesn't, and fix her own points if Dev got them wrong.

**Sam, 41, the planner.** Planned a Thursday tennis singles match in the app with a coworker who has no account. Nobody pressed Start. On Friday the game still says "Upcoming." He wants to put the score on it or say it didn't happen.

### 1.2 Positioning

> "I played yesterday and have videos" takes under two minutes on a phone, notifies nobody misleadingly, and leaves an honest record that everyone named in it can live with.

### 1.3 How the game kinds compare

| | Planned (today) | Live (today) | Logged (new) |
|---|---|---|---|
| How it's created | Create, then Plan a Game | A planned game after Start | Create, then Log a Game You Played; or "Record the Result" on a planned game |
| Status shown | Upcoming | Live | Final |
| Date shown | Planned date | Start time | The day it was played; the time only if one was given |
| "Game started" notification | No | Yes, when started | Never |
| People join by | Joining or accepting an invitation | Same | Being added by the logger; nobody can join |
| Who can see it | Public / Protected / Private | Same | Anyone with the link, or only the people in the game. Never listed in Discover |
| Marked "Recorded by @x" | No | No | Yes |

---

## 2. Decisions and defaults

### 2.1 Settled by the owner

| # | Decision |
|---|---|
| O1 | A logged game can be seen by anyone with its link and on its players' profiles. Nobody new can join it. It is never listed in Discover's find-a-game lists. |
| O2 | Friends with accounts are added immediately and notified, and they can remove themselves. There is no acceptance step. |
| O3 | People without accounts (guests) will be able to claim their games when they sign up. Claiming is built later, but this release must record guests so that claiming is possible (§5.4). |
| O4 | For long videos in this release, "add it as a link" is offered where the upload fails. Raising the upload limit comes later. |
| O5 | "Recorded by @x" is visible to everyone and kept understated. |

### 2.2 Engineering defaults the owner can overturn

| # | Default | Why |
|---|---|---|
| D1 | Ships as one release, built in steps that are each usable alone (§13). | Value arrives early; each step can be tested on its own. |
| D2 | An explicit "Plan a Game" / "Log a Game You Played" choice. The form never changes mode because of the date picked. | A date near "now" is ambiguous, and a form that changes shape is disorienting. |
| D3 | The game is saved before any media is uploaded. | A failed 100 MB upload must never lose the game. |
| D4 | The logger is a player by default, with an "I didn't play in this game" option. | Most loggers played. Without this, the game is missing from their own profile. |
| D5 | Start and End ask for confirmation. | Both are one tap today, and Start notifies people. |
| D6 | Guests work in singles as well as team games. | Tennis and pickleball singles against a friend without an account is a core casual case. |
| D7 | The "Did this game happen?" prompt appears **3 hours after the planned start time**. | Most casual games finish within 3 hours. Earlier would nag games that are still being played. |
| D8 | Log mode accepts dates from **today back to 2 years ago**. | Catches typos (for example, the wrong year) without blocking old memories. |
| D9 | The logged date defaults to **today**. Time of day is optional and hidden behind "Add Time". | Most games are logged the same day or the next. |
| D10 | Visibility choices in log mode: **"Anyone with the link"** (default) or **"Only people in this game"**. | O1 is the default. The tighter option covers sensitive cases such as children or private sessions. |
| D11 | Stats on a logged game: each player with an account enters only their own. The logger and editors can enter stats for anyone. Only the logger and editors can change the score. This matches today's "Self-report" option. | People are tagged without agreeing, so other players must not write stats for them. The scorekeeper still can. |
| D12 | A guest is added by name only. No contact details are asked for. The logger's earlier guests are suggested for reuse. | Reuse is what makes "claim all my games" possible later, without collecting anyone's phone number or email. |
| D13 | Someone who removes themselves is not told to anyone and cannot be added back to that game. Their stats in that game are deleted. Media they uploaded stays unless they delete it. Removal is confirmed first (T3); there is no undo afterwards. | Avoids social friction, and makes removal meaningful. A confirmation is enough protection against a slip, and a timed undo is hard to reach with a keyboard or screen reader. |
| D14 | "Record the Result" on a planned game keeps the game's existing visibility, closes joining, and withdraws pending invitations. Players already on it get a "result recorded" notification. For Discover it is treated like any finished planned game: if it was Public, it stays findable under Completed. The never-in-Discover rule (O1) applies to games created by logging. | People who joined a planned game already agreed to be in it, at the visibility it had. |
| D15 | "It Didn't Happen" marks the planned game as Cancelled and notifies nobody. | A notification about a game that didn't happen days ago is noise. |
| D16 | Once 3 hours have passed and a planned game was never started, it is shown as **"Awaiting result"** to everyone and drops out of Discover's "Upcoming" list. | It stops being falsely "Upcoming" forever. |
| D17 | "Recorded by @x" appears on the game page only, not on cards. | Keeps it understated (O5). |
| D18 | In the Activity Feed, a logged game is placed by **when it was recorded**, labelled with the day it was played. Profiles and other lists order by the day played. | Otherwise a game logged today for last week is buried below newer games in followers' feeds. |
| D19 | A tagged friend's game appears in their profile's Game History according to their existing "Show game history" privacy setting. That setting must be honoured for all games, not only logged ones. | Today the setting appears to be stored but not applied anywhere (§17). |

---

## 3. Entry points

### 3.1 "Log a Game You Played"

Every existing "Create Game" button (navbar, Games page, Activity Feed empty state, profile empty state) leads to the create page. The create page now begins with a choice:

- **Plan a Game:** "Set a time and invite people to join." This is today's flow, with one change: a past date shows a warning (E4).
- **Log a Game You Played:** "Record a game that already happened, with the score, players and videos."

**Acceptance criteria**

| # | Criterion |
|---|---|
| E1 | Someone who opens the create page without having chosen sees both choices before any form fields. Neither is preselected. |
| E2 | Choosing either one shows its form. Each form has its own address, so it can be linked to directly (E3 and E4 lead straight to Log a Game You Played), a reload keeps the chosen form, and the browser's Back button returns to the choice. If fields were filled in, going back asks the user to confirm discarding them. |
| E3 | The profile Game History empty state, shown to the profile owner, offers "Log a Game You Played" in addition to its existing action. |
| E4 | In Plan a Game, picking a date and time that has already passed shows an inline message, "That time has passed. Log it as a game you played?", with a button that switches to Log a Game You Played and carries over the sport, format and date. Planning a past game is still allowed if the user ignores the message. |
| E5 | The form never changes mode by itself. The mode changes only when the user chooses it. |

### 3.2 "Did this game happen?" on a planned game

**Who sees it:** the owner and editors of a game that is not part of a league or group. League and group games show "Awaiting result" but no banner. **When:** from 3 hours after the planned start time (D7), for as long as the game has not been started, recorded, or cancelled. **Where:** at the top of the game page, as an inline banner (not a dialog).

> **Did this game happen?** It was planned for {date}.
> [Record the Result] [It Didn't Happen]

**Acceptance criteria**

| # | Criterion |
|---|---|
| E6 | The banner appears for the owner and editors only, and only once the planned start time is at least 3 hours past and the game has not been started, recorded or cancelled. |
| E7 | Other viewers see no banner. The status reads "Awaiting result" instead of "Upcoming" (D16). |
| E8 | **Record the Result** opens the log flow (§4) prefilled from the game: sport, format, planned date and time, location, teams and players already on it. The date can be changed, but only to the past. |
| E9 | On saving from E8, the existing game becomes a logged game, not a new one. It keeps its link and its existing visibility (D14). Joining closes, any pending invitations are withdrawn, and invitees who open them see "This game has already been played." Before saving, the flow says how many pending invitations will be withdrawn. |
| E10 | Players already on the game get the "result recorded" notification (§7.1). Players newly added in the flow get the "added you" notification. |
| E11 | **It Didn't Happen** asks for confirmation. On confirming, the game shows as Cancelled. It leaves Upcoming and Awaiting result, pending invitations are withdrawn, and nobody is notified (D15). |
| E12 | A planned game that already has a live start is never prompted. |
| E13 | Games planned before this release that meet E6 get the banner too. |

---

## 4. The log flow

Phone first. The flow can be one scrolling page or short steps; design decides. The order of the questions is fixed:

| Order | Question | Required? | Default | Notes |
|---|---|---|---|---|
| 1 | Sport and format | Required | None | Same sports and formats as today. Advanced format options (periods, best-of and so on) use today's defaults and can be changed later in Edit. |
| 2 | When did you play? | Date required. Time optional. | Today. Time hidden behind "Add Time". | Only today back to 2 years ago (D8). The date is in the logger's own time zone. If the date is today and a time is given, the time must already have passed. |
| 3 | Who played? | Two sides required | Side 1 includes the logger (D4). Teams are named "Team 1" and "Team 2" and can be renamed. | See §5. A team side may be left unnamed if it has players. |
| 4 | Final score | Optional | Empty, with "Skip, no score" | Same score entry as today for the sport: two totals, or set by set. A score is entered for both sides or skipped for both. |
| 5 | Caption | Optional | Empty | Shown on the game page like today's game description, up to 1,000 characters. |
| 6 | Location | Optional | Empty | Same location picker as today. |
| 7 | Who can see this game? | Required | "Anyone with the link" (D10) | Short explanation underneath (copy in §16). |
| 8 | Save Game | | | |

**Deliberately not asked:** per-player stats (entered on the game page afterwards), who can enter stats (fixed, D11), editors, and whether people can join (they can't).

**Acceptance criteria**

| # | Criterion |
|---|---|
| L1 | The questions appear in the order above. Only sport and format, the date, and two valid sides are needed to save. |
| L2 | The date picker cannot select a future date or a date more than 2 years ago. A date typed outside that range shows "Pick a date that has already happened." or "Pick a date within the last 2 years." |
| L3 | With no time given, the game is shown everywhere with its date only. No made-up time such as "12:00 AM" appears. |
| L4 | "Skip, no score" saves the game without a score. The game page then shows "No score recorded" and lets the logger add one later. |
| L5 | A partly entered score is validated with today's score rules for the sport before saving. |
| L6 | Nothing is saved until Save Game is pressed. Leaving the flow with entries asks "Discard this game?". |
| L7 | After a successful save, the user lands on the new game page with the media panel (§9) as the primary next step, and a toast reads "Game saved". |
| L8 | Saving can't be submitted twice. The Save button shows "Saving…" and is disabled while saving. |

---

## 5. Players

### 5.1 Sides by format

| Format | Each side holds | Notes |
|---|---|---|
| Singles (tennis, pickleball) | Exactly one person: an account holder or a guest | The logger is on side 1 by default. |
| Doubles | Up to two people | |
| Team sports | A team name plus any number of players, up to today's team-size limits (guests don't count toward the limit, as today) | A side may have a name and no players. |

### 5.2 Adding people

One search field per side, with the visible label "Add Players" and the placeholder "Search people or type a name…".

- Results show account holders. People the logger follows or is followed by come first.
- The last suggestion is always **Add "{typed name}" as a guest**. The logger's previous guests whose names match appear above it, labelled "Guest · {n} games" (D12).
- An added person can be removed with an accessible "Remove {name}" control.

### 5.3 The logger

| # | Criterion |
|---|---|
| P1 | The logger appears on side 1 as "You" when the flow opens. |
| P2 | "I didn't play in this game" takes the logger off the sides. The logger remains the game's owner either way. |
| P3 | The logged game appears in the logger's own Game History if they played. |

### 5.4 People without accounts (guests)

What a guest is, in product terms: **a person known only by the name the logger typed, belonging to the logger's list of guests, and attached to the games the logger put them in.** Reusing the same guest across games is what lets one person later claim all of them at once.

| # | Criterion |
|---|---|
| P4 | A guest can be added on either side in every format, including singles (D6). |
| P5 | Only a name is asked for, with the hint "Use a first name or nickname. Anyone who can see this game will see it." No email or phone number is asked for. |
| P6 | When adding a guest, the logger's earlier guests with matching names are offered first. Picking one reuses that guest, and the guest's game count goes up. Guests brought to group games as a sign-up "+1" are not offered. |
| P7 | Guests are shown with a "Guest" label everywhere they appear: the sides, the score, and the participant list. |
| P8 | Guests have no stats in this release, and the stats area doesn't offer them. |
| P9 | After adding the first guest, the flow shows once: "{name} can claim this game if they join Playground." |
| P10 | Guests can't sign in or be notified, and they never appear in people search. |

**What the guest sees later (not built now, recorded so this release supports it):** the logger or another player shares a claim link. The guest opens it, signs up or signs in, and sees "Dev added you as 'Jamie' to 3 games." They choose which games to claim. Claimed games appear on their profile, and "Jamie (Guest)" is replaced by their account in those games. Games they don't claim stay as guest entries.

### 5.5 Account holders

| # | Criterion |
|---|---|
| P11 | Account holders are added immediately, with no acceptance step (O2), and are notified when the game is saved (§7). |
| P12 | Someone who has blocked the logger, or whom the logger has blocked, can't be added. They don't appear in search. If they are reached another way, the message is "You can't add {name} to this game." It doesn't say why. This applies whenever a person adds someone directly, on any game. League schedules and group sign-ups that fill rosters automatically are not affected. |
| P13 | The same person can't be on both sides, or added twice. |
| P14 | Someone who removed themselves from this game can't be added back to it (D13). Searching for them shows "{name} removed themselves from this game." |

### 5.6 What the logger can correct afterwards

See §12.

---

## 6. What saving does and does not do

| # | After saving a logged game… |
|---|---|
| S1 | It shows as **Final**, dated the day it was played (with the time, if one was given). |
| S2 | At no moment is it shown as Upcoming, Live, or Awaiting result: not on its page, not on cards, not in any list. |
| S3 | No "game has started" notification is sent to anyone. |
| S4 | Account holders on it get exactly one "added you" notification each. The logger gets none. |
| S5 | Nobody can join it. No Join button appears to anyone, and invitations can't be sent from it. |
| S6 | With "Anyone with the link", anyone with the link can view it, signed in or not. It appears in its players' profile Game History to signed-in viewers, subject to the players' privacy settings; signed-out visitors don't see logged games in profile lists. Whether the link is unguessable is open question 7. With "Only people in this game", only its players, the logger and editors can view it. |
| S7 | A game created by logging never appears in Discover under any filter (Upcoming, Live, Completed and so on) or in any location or sport search. A planned game whose result was recorded keeps the Discover behaviour of its visibility (D14). |
| S8 | The game page shows "Recorded by @{logger}" next to the date, in muted text (O5, D17). |
| S9 | It appears in the Activity Feed of the people who follow its players, if they can view it, placed by when it was recorded and labelled with the day played (D18). |
| S10 | It changes nothing else: no ratings, no standings, no other games. |

---

## 7. The tagged friend's experience

### 7.1 Notification

> **Added to a Game**
> **{loggerName}** added you to a {sport} game on {date}

The notification opens the game page. It is delivered in-app like today's notifications. A game recorded from a planned game sends players who were already on it "**Result Recorded** · {name} recorded the result of your {sport} game on {date}" instead.

### 7.2 On the game page

A tagged player who hasn't dismissed it sees an inline note: "{loggerName} added you to this game." with **Remove Me** and a dismiss control. **Remove Me** is also always available from the player's own entry in the participant list, in every state of the game.

### 7.3 Acceptance criteria

| # | Criterion |
|---|---|
| T1 | The notification shows the logger's name, the sport and the date played, and opens the game page. |
| T2 | The game page shows the tagged player the "added you" note, with Remove Me, until they dismiss it or remove themselves. |
| T3 | Remove Me asks: "Remove yourself from this game? It will no longer appear on your profile, and any stats recorded for you here will be deleted." Buttons: **Remove Me** / **Cancel**. |
| T4 | After removal: in a singles game their side and its score stay and show as "Former player"; in doubles and team games they leave the side, and the side keeps its name and score. In every format their stats in that game are gone, and the game is off their Game History. Media they uploaded stays, and they can still delete it themselves if they can still view the game. A toast reads "You've been removed from this game." |
| T5 | Removal works however long ago the game was saved. A logged game's results are never finalized, so removal is always available (§17, item 4). |
| T6 | Nobody is notified of a removal (D13). The logger sees the person gone from the side. |
| T7 | The game appears in the tagged player's Game History like any game they played. If their "Show game history" setting is off, it doesn't appear to other viewers (D19). If their profile is private, the same follower rule applies as for the rest of their profile. |
| T8 | A tagged player can view the game even if it is set to "Only people in this game". |
| T9 | If a tagged player later blocks the logger, they stay on the game unless they remove themselves. The game stays in their own game lists, so Remove Me stays reachable. Nobody sees, in their Activity Feed, a game owned or recorded by someone they have blocked or who has blocked them. Media hidden by blocking stays hidden, as it is today. |

**Blocking and muting today:** users can block each other (Settings → Privacy → Blocked users). Blocking already prevents messaging and game invitations, and hides a blocked person's media. There is no mute feature, so no muting rule is included.

---

## 8. Stats on a logged game

| # | Criterion |
|---|---|
| ST1 | Each tagged player with an account can add and edit only their own stats (D11). |
| ST2 | The logger and editors can add and edit stats for any account holder in the game. |
| ST3 | Only the logger and editors can change the score. |
| ST4 | A player who sees stats recorded for them by the logger can correct or clear their own. |
| ST5 | Stats are offered on the game page after saving, not in the log flow. The stats area on a logged game with no stats reads "No stats yet. Players can add their own." |
| ST6 | Guests don't get stat rows (P8). |

---

## 9. Media as the primary next step

After saving, the game page opens with a media panel above everything else except the score:

> **Add Photos & Videos**
> Photos up to 10 MB (JPEG, PNG, WebP, GIF) · Videos up to 100 MB (MP4, MOV, WebM)
> [Choose Files] [Add a Link] [Skip for Now]
> Long video? Upload it to YouTube or Vimeo and add the link.

| # | Criterion |
|---|---|
| M1 | The limits and accepted types are visible **before** files are chosen. This applies on every game that accepts media, not only logged ones. |
| M2 | Several files can be chosen at once. Each file shows its own row with name, progress and state (Waiting, Uploading, Done, Failed). |
| M3 | A file over its limit is rejected before upload. Its row shows "{filename} is over 100 MB." (or 10 MB) with an **Add as Link** button that opens Add a Link. The other files continue. |
| M4 | A file of an unaccepted type shows "{filename} isn't a supported type. Use JPEG, PNG, WebP, GIF, MP4, MOV or WebM." The other files continue. |
| M5 | A failed upload shows **Retry** and **Remove** on its row. Retry re-sends only that file. |
| M6 | While uploads are running, the panel shows "Keep this page open until your uploads finish." Leaving or closing the page asks for confirmation. If the user leaves anyway, finished files stay, unfinished ones are lost, and the game itself is unaffected. |
| M7 | The existing too-many-uploads message appears if the rate limit is hit, and finished files are kept. |
| M8 | "Skip for Now" collapses the panel. The game page's media area keeps its "Add photos & videos" empty state for anyone who may add media. |
| M9 | Who may add media: the logger, editors, and players with accounts. Who may remove it: the person who added it, the logger, and editors. This is meant to match today's rules; design confirms it (§17, item 13). |
| M10 | A photo and a video taken with the default camera settings of a current iPhone and a current Android phone, chosen from the phone's library, either upload and play or show a clear message saying why not. Testers check this explicitly, including on desktop Chrome and Firefox. |
| M11 | Media shows no capture date. The game's date is the date shown. |

---

## 10. How logged games appear

### 10.1 Dates

| Where | Wording |
|---|---|
| Cards, within 7 days of the day played | Relative day: "Today", "Yesterday", "Saturday", plus the time if one was given |
| Cards, older | "Nov 22, 2026", plus the time if one was given |
| Game page | "Played Saturday, Nov 22, 2026" (plus the time) · "Recorded by @dev" |
| Activity Feed | Placed by when it was recorded (D18). The card shows the day played, as above. |

### 10.2 Lists

| Surface | Planned | Live | Finished live game | Logged game |
|---|---|---|---|---|
| Discover | Upcoming filter, until 3 h past (then out) | Live filter | Completed filter | Never listed |
| Activity Feed | By planned date | By start | By start | By time recorded |
| Profile Game History | By date | By date | By date | By day played |
| Status label | Upcoming, then Awaiting result | Live | Final | Final |

**Acceptance criteria**

| # | Criterion |
|---|---|
| A1 | A logged game played last week and logged today appears at the top of followers' Activity Feeds today, showing last week's date. |
| A2 | The same game appears in profiles' Game History among games of last week. A game logged with only a date sorts at the start of that day in the logger's time zone, so next to games from neighbouring time zones it can appear a few hours out of order. |
| A3 | No card or page ever shows a logged game as "just now" unless it was logged with a time that really was just now. |
| A4 | A planned game more than 3 hours past its start and never started shows "Awaiting result", and is absent from Discover's Upcoming filter. |
| A5 | Dates and times are written in the viewer's own language and regional format; the wording in §10.1 shows the English form. |
| A6 | A game logged with a date and no time shows the same calendar day to every viewer, whatever time zone they are in. A game logged with a time shows that moment in each viewer's own time zone. |

---

## 11. Live games: confirmations and the late-Start redirect

| # | Criterion |
|---|---|
| G1 | **Start Game** asks: "Start the game now?" / "It will show as live, and everyone on a team will be notified." Buttons: **Start Game** / **Cancel**. |
| G2 | **End Game** asks: "End the game?" / "The score will show as final. You can still correct it afterwards." Buttons: **End Game** / **Cancel**. |
| G3 | If Start is pressed 3 hours or more after the planned start time, the dialog instead reads: "This game was planned for {date}. Did it already happen?" Buttons: **Record the Result** (opens §3.2's flow), **Start It Now** (starts live, as today), **Cancel**. Only for games that are not part of a league or group. |
| G4 | Starting live within the 3-hour window records the actual start time, as today. |
| G5 | Cancel in either dialog changes nothing, and focus returns to the button that opened it. |

---

## 12. Correcting and deleting a logged game

| # | Criterion |
|---|---|
| C1 | The logger and editors can edit the date (past only, within D8), the time (add, change or remove it), format details, team names, sides and players (add and remove account holders and guests), the score, the caption, the location and the visibility (the two log-mode options for games created by logging; a planned game whose result was recorded keeps today's three options). In singles, a "Former player" side can't be given to someone else: the organizer removes that side, adds the player and enters the score again. |
| C2 | The sport can't be changed. Edit says "To change the sport, delete this game and log it again." |
| C3 | Adding an account holder while editing sends them the "added you" notification. Removing someone sends nothing. Removing someone who has stats in the game asks for confirmation first, because their stats are deleted with them. |
| C4 | Edits never make the game Upcoming or Live, and never reopen joining. |
| C5 | **Delete Game** asks: "Delete this game? This removes it for everyone, along with its photos, videos and stats. You can't undo this." Players aren't notified. The game disappears from every profile and feed. |
| C6 | Players other than the logger and editors can't edit anything except their own stats (ST1) and their own removal (T3). |

---

## 13. Build steps (each usable alone)

| Step | Delivers | Usable alone because |
|---|---|---|
| 1 | Start and End confirmations (G1, G2, G5) | It protects every live game today. |
| 2 | Log a Game You Played: entry, flow, players and guests, saving rules, tagged-friend notification and Remove Me, stats rules, visibility | It covers the whole "I played yesterday" case, even with today's media section. |
| 3 | Media panel: limits up front, per-file progress and retry, link fallback, keep-page-open | It improves media on every game. |
| 4 | "Did this game happen?" banner, "Awaiting result", It Didn't Happen, late-Start redirect (G3) | It fixes planned games stuck as "Upcoming". |
| 5 | Activity Feed placement by time recorded, and date wording (§10) | It is a pure presentation improvement. |

---

## 14. Errors, partial failures, empty states, abandonment

| Situation | What the user sees |
|---|---|
| Save fails (network or server) | "Couldn't save the game. Your entries are still here. Try again." Entries are kept. |
| Someone can't be added | Nothing is saved. The flow stays open with the message next to each person concerned, and the entries are kept. The game, its players and its score save together or not at all. |
| Adding a blocked person | "You can't add {name} to this game." |
| Same person twice or on both sides | "{name} is already in this game." |
| Singles side empty | "Add a player to each side." |
| Team side with no name and no players | "Give each side a name or add a player." |
| Future time today | "Pick a time that has already passed." |
| Record the Result fails | "Couldn't record the result. Try again." The game stays as it was. |
| It Didn't Happen fails | "Couldn't update the game. Try again." |
| Remove Me fails | "Couldn't remove you. Try again." |
| Upload errors | M3 to M7 |
| The logger abandons the flow | Nothing is saved, so there is never a half-made game (L6). |
| Logged game with no score | "No score recorded", plus **Add Score** for the logger and editors |
| Logged game with no media | "No photos or videos yet", plus **Add Photos & Videos** for those who may add |
| Logged game with no stats | ST5 |

The core rule: **no failure leaves a logged game showing as Upcoming or Live, and no failure loses what the user entered.**

---

## 15. Mobile and accessibility

| # | Requirement |
|---|---|
| X1 | The whole flow works one-handed on a 360 px wide phone, and at 320 px without horizontal scrolling. The primary action of each step sits within thumb reach at the bottom, clear of the phone's home indicator, and never covers the field being typed in. |
| X2 | Touch targets are at least 44×44 px, including the "Remove {name}" controls, set and score steppers, and upload row buttons. |
| X3 | Score inputs bring up the numeric keyboard on phones. The name and search fields don't auto-capitalise or autocorrect usernames, and the browser doesn't offer saved passwords or contact details in them. Pasting works in every field. |
| X4 | Everything works by keyboard alone, in a logical order. The people search is a proper combobox: arrow keys move through results, Enter picks one, Escape closes. |
| X5 | Every field has a visible label. Errors appear next to their field, are announced to screen readers, and are tied to the field. On a failed save, focus moves to the first error. |
| X6 | When the flow moves to a new step or section, focus moves to its heading. |
| X7 | Dialogs (Start, End, late Start, Remove Me, It Didn't Happen, Delete, Discard) trap focus, close on Escape, and return focus to what opened them. |
| X8 | The "Did this game happen?" banner and the "added you" note are inline content, not pop-ups, and are reachable in reading order. |
| X9 | Upload progress is announced politely at start, finish and failure of each file, not at every percentage. |
| X10 | "Guest", "Final", "Awaiting result" and "Recorded by" are conveyed in text, never by colour alone. |
| X11 | With reduced motion preferred, step transitions, progress animations and toasts appear without motion. |
| X12 | The date picker is usable by keyboard and screen reader. Unselectable dates are announced as unavailable. |
| X13 | Long text never breaks the layout: guest names, team names, usernames, captions and file names wrap or shorten with the full text still available. Guest names and team names can be up to 50 characters, and a name that is too long says so next to the field. |
| X14 | Toasts and inline status messages ("Game saved", "You've been removed from this game.", save and upload errors) are announced to screen readers without moving focus. |
| X15 | On a phone, opening the flow or a step doesn't put the cursor in a field by itself, so the keyboard doesn't cover the screen before the user chooses a field. |
| X16 | Every control shows a visible focus indicator when reached by keyboard, including the two choices on the create page, the suggestions in the people search and the buttons on each upload row. |

---

## 16. Copy

Proposed wording. Content design may polish it. Every string needs a translation key. Button labels use Title Case to match the app. In the shipped strings, ellipses use "…", quotation marks and apostrophes are curly, and a number stays on the same line as its unit ("100 MB" never breaks between the two). The app's older strings use straight apostrophes and three dots; bringing those in line is a separate clean-up. The message for a person who can't be added deliberately gives no reason and no next step (P12).

**Create page**
- Plan a Game · "Set a time and invite people to join."
- Log a Game You Played · "Record a game that already happened, with the score, players and videos."
- Past-date nudge: "That time has passed. Log it as a game you played?" · button: Log It Instead
- Discard: "Discard this game?" · "What you've entered will be lost." · Discard / Keep Editing

**Log flow**
- What did you play?
- When did you play? · Add Time · Time (optional)
- Who played? · Team 1 · Team 2 · You · I didn't play in this game
- Add Players · placeholder "Search people or type a name…" · Add "{name}" as a guest · Guest · Guest · {count, plural, one {# game} other {# games}}
- Guest hint: "Use a first name or nickname. Anyone who can see this game will see it."
- Claim hint: "{name} can claim this game if they join Playground."
- Remove {name}
- Final score · Skip, No Score
- Caption (optional) · placeholder "e.g. Saturday run at the park…"
- Location (optional)
- Who can see this game?
  - Anyone with the link · "It won't appear in Discover, and no one else can join."
  - Only people in this game · "Only the players and organizers can see it."
- Save Game · Saving… · toast "Game saved"

**Game page**
- Played {date} · Recorded by @{username}
- Former player
- No score recorded · Add Score
- "{loggerName} added you to this game." · Remove Me · Dismiss
- Remove confirm: "Remove yourself from this game?" · "It will no longer appear on your profile, and any stats recorded for you here will be deleted." · Remove Me / Cancel
- Toast: "You've been removed from this game."
- Organizer removing a player who has stats: "Remove {name}?" · "Their stats in this game will be deleted." · Remove {name} / Cancel
- "{name} removed themselves from this game."
- No stats yet. Players can add their own.

**Planned games**
- Status: Awaiting result
- Banner: "Did this game happen?" · "It was planned for {date}." · Record the Result / It Didn't Happen
- It Didn't Happen confirm: "Mark this game as not played?" · "It will show as cancelled. This can't be undone." · Mark as Not Played / Cancel
- Withdrawn invitation: "This game has already been played."

**Live controls**
- "Start the game now?" · "It will show as live, and everyone on a team will be notified." · Start Game / Cancel
- "End the game?" · "The score will show as final. You can still correct it afterwards." · End Game / Cancel
- "This game was planned for {date}. Did it already happen?" · Record the Result / Start It Now / Cancel

**Media panel**
- Add Photos & Videos
- "Photos up to 10 MB (JPEG, PNG, WebP, GIF) · Videos up to 100 MB (MP4, MOV, WebM)"
- Choose Files · Add a Link · Skip for Now
- "Long video? Upload it to YouTube or Vimeo and add the link."
- Waiting · Uploading… · Done · Failed · Retry · Remove
- "{filename} is over {limit}." · Add as Link
- "{filename} isn't a supported type. Use JPEG, PNG, WebP, GIF, MP4, MOV or WebM."
- "Keep this page open until your uploads finish."
- No photos or videos yet

**Notifications**
- Added to a Game · "<link>{loggerName}</link> added you to a {sportType} game on {date}"
- Result Recorded · "<link>{name}</link> recorded the result of your {sportType} game on {date}"

**Edit and delete**
- "To change the sport, delete this game and log it again."
- "Delete this game?" · "This removes it for everyone, along with its photos, videos and stats. You can't undo this." · Delete Game / Cancel

**Errors:** as listed in §14, plus "Pick a date that has already happened." and "Pick a date within the last 2 years."

---

## 17. What the product doesn't support today (for design)

Stated as behaviour. Design decides how to close each gap.

1. Games have no "visible by link, not listed in Discover" setting. Today's options are Public (findable and joinable), Protected (findable, joining by invitation) and Private (invitees only). Leagues have an unlisted setting; games don't.
2. A finished game can't be created in one step. Today a game must be started and then ended. Start and End can be given past times, but the web app never sends them. Starting also sends the "game started" notification regardless of the time given.
3. There is no "added you to a game" or "result recorded" notification.
4. Joining stays open on a finished game until results are finalized. Once finalized, players can no longer remove themselves or edit their own stats. A logged game needs joining closed **and** self-removal and own-stats editing kept open.
5. Guests can only be added to teams, not to singles, although the app can already display a guest as a singles player. Guests are tied to one team in one game: they are not reusable across games and can't be linked to an account.
6. The "Show game history" setting is saved but doesn't appear to be applied when others view a profile.
7. Blocking is checked when sending game invitations. Until the first step of this work it was not checked when someone was added to a game directly; that check now exists for every game (P12). The app has no screen that adds other people yet, so the "You can't add {name} to this game." message arrives with the logging flow.
8. The Activity Feed orders games only by their date.
9. Nothing records that a game's result was entered after the fact, or by whom.
10. Planned games past their time are still listed as Upcoming. There is no "Awaiting result" notion. Cancelling a planned game exists on the server but not in the web app.
11. A game description is supported and displayed today, but neither the create form nor the edit form offers it.
12. Team scores are already limited to organizers and editors in every stats setting. Under "Self-report" a singles player can still change their own side's score. On logged games only the logger and editors can change the score (open question 5 asks whether that should hold for every Self-report game).
13. Who may remove a photo, video or link from a game today has not been confirmed against M9.
14. Signed-out visitors can open Public and Protected games by link today; Private games send them to the home page.
15. Game addresses are sequential numbers, so a game that is "not listed" can still be found by trying numbers (open question 7).
16. Today anyone signed in can add any other account to a team on a Public game that isn't finalized, and any team member can remove a teammate. This release closes both before logging is built.

---

## 18. Out of scope for this release

| Item | Why |
|---|---|
| The baseball/football stats dead end | It's a separate bug fix, tracked on its own. |
| Raising the 100 MB video limit, resumable uploads | O4: the link fallback covers it for now, and raising the limit is a larger piece of work. |
| Claiming guest games | O3: built later. This release only makes it possible. |
| Stats inside the log flow | They add many steps for a minority need. They're on the game page instead. |
| Result confirmation or dispute between players | There are no casual ratings, so nothing yet depends on trust. The "Recorded by" mark keeps the option open. |
| Ratings or Elo for casual games | Not planned. |
| Duplicate detection (two friends logging the same game) | The "added you" notification usually reaches the second friend first. |
| Reading capture dates from photos and videos | It's unreliable on the web, and the logger knows the date. |
| Direct add on planned (future) games | See open question 1. |
| Tagging people in individual photos or videos | Being on a side is the only tag. |
| Reminder notification for "Did this game happen?" | It would be a new notification. The banner comes first. |
| Changing the sport of a logged game | Delete and log again (C2). |
| Descriptions (alternative text) and captions for uploaded photos and videos | The gallery's behaviour for these is unchanged in this release. It is an accessibility gap worth its own piece of work. |
| An undo after Remove Me | The confirmation is the protection (D13). |

## 19. Later releases

| Item | Why later |
|---|---|
| Claim link for guests | O3. It's the growth loop for people without accounts. |
| Stats in the log flow, starting with basketball points | Once the core flow has proven itself. |
| Duplicate warning (same sport, same day, overlapping players) | If duplicates show up in practice. |
| Higher video limit and resumable uploads | O4. It needs storage and processing work. |
| "Did this game happen?" reminder notification to organizers | It would make §3.2 reach organizers who don't revisit the game. |
| Removal requests for media a person appears in | If tagged people ask for it. |
| Result confirmation by an opponent | Only if casual ratings are introduced. |

---

## 20. Open questions for the owner

1. **Should organizers also be able to add people directly to *planned* games, without an invitation?**
   - Recommended: **no**. Planned games keep invitations, and direct add is for games already played. Adding someone to a future game commits them to showing up, which is different from recording that they played.
   - Cost of yes: fewer taps when planning, but people find themselves on games they never agreed to attend, with their names publicly attached.
2. **On a logged game, may the logger enter stats for tagged friends, or only the friends themselves?**
   - Recommended: **the logger may**, and each friend can correct or clear their own (D11, ST4). The scorekeeper is usually the logger.
   - Cost of friends-only: most logged games never get stats, because friends rarely come back to add them.
3. **Should a game logged today for last week appear at the top of followers' Activity Feeds?**
   - Recommended: **yes**, placed by when it was recorded and labelled with the day played (D18).
   - Cost of placing it by date played: logged games are effectively invisible in the feed, which defeats the bragging-rights reason for logging.

Raised by the technical design and its reviews:

4. **With "Show game history" off, should that person's games also stop reaching their followers' Activity Feeds through them?**
   - Recommended: **yes**.
   - Cost of no: the profile list is hidden, but each game still reaches their followers.
5. **Under "Self-report", should only the organizer and editors change the score on every game, or only on logged games?**
   - Recommended: **every game**. Built for logged games only until answered.
   - Cost of logged-only: in a planned singles game either player can still change their own side's score.
6. **Should group games get "Did this game happen?" and Record the Result in this release?**
   - Recommended: **no**. They show "Awaiting result", and group admins can already cancel.
   - Cost of yes: a second result flow of about the same size, for games whose players come from sign-ups.
7. **Should "Anyone with the link" be an unguessable link?**
   - Recommended: **yes**. Someone who is not in the game could then reach it only three ways: the full link, the Activity Feed (when they follow a player whose history is visible), or a player's visible Game History. Opening the game's address without the link shows "not available".
   - What yes protects: nobody can find logged games by trying numbers, signed in or not.
   - What yes does not protect: anyone who was shown the game can open it and pass the link on, and a tagged player with hidden history is still visible to people who can see a co-player's Game History.
   - Cost of no: game addresses are sequential numbers, so a stranger can step through every such game and see its players, guests, stats and media, which also defeats "Show game history" for people who were tagged. The option would then be renamed "Anyone can view".
   - Cost of yes: a medium-to-large addition to the first logging pull request, a matching client change, and a longer link.
8. **When a tagged player removes themselves from a singles game, does the side stay?**
   - Recommended: **yes**, shown as "Former player" with the score kept (T4).
   - Cost of removing the side: the result is lost, and the confirmation would have to warn about that.
9. **Should games you play in stay in your own lists after you block, or are blocked by, their owner?**
   - Recommended: **yes** (T9). This changes how blocking works today, for every game.
   - Cost of no: a tagged player who blocks the logger can reach the game only through the old notification.
