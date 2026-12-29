---
name: add-sport-type
description: Use when you add a sport to the web client, or give a sport a new format, rule or statistic.
---

# Adding a sport

The compiler and the tests name nearly every place a sport needs, so this page does not list them. It says what to settle first, where to start, and what neither of them sees.

## Settle first

Everything starts from the backend's schema, so the backend comes first. Ask about anything the schema does not answer.

- **Formats:** the text of each. A format with the same name as another sport's shares its text and its settings. A sport may have no formats.
- **The kind of score:** points, sets or tennis, the same as the backend's. The display and the form follow from it.
- **Rules a person may choose:** the label in the form, the values allowed, and how the rule reads in the line on the game page ("2 halves"). Use another sport's rule if it means the same.
- **Statistics:** the columns in order, a short and a full name for each, which can be sorted, which one sorts the table when it opens, which the server calculates, and which may not exceed another.
- **Two colours and an icon:** a background and a foreground, for light and for dark, not easily taken for another sport's.

## The way to work

Read a finished sport first: search `src`, `messages`, `__tests__`, `tests` and `docs` for `soccer`, in any case. It is scored in points and has one table of statistics. Read another where yours differs: volleyball for sets and a statistic the server calculates, tennis for single players, baseball for no formats and several tables of statistics.

1. **The game.** Copy the schema with the command, never by hand, and again if the backend moves on. A scalar the client does not know yet goes into `codegen.ts`. Run the type check, start at `src/lib/constants.ts` and the sport's settings in `src/graphql/game.graphql`, and follow the errors. In `src/features/stats/categories.ts` an empty list stands in for the statistics; one unit test, and the type check of another, stay red until they are there.
2. **The statistics.** Write the row's fragment in `src/features/stats/` and the mutation that saves it, then add the category in `categories.ts`. The compiler and the unit tests ask for the rest.

After each, run the unit tests. They walk every sport and every category. Where one asks for an example of yours, write what you settled, not what the code gives. A file with "0 tests" has not started: the sport is still missing from `constants.ts` or `game-rules.ts`.

At the end, search for the finished sport once more. Every file that names it names yours too, or you can say why not.

## What nothing checks

Neither the compiler nor a unit test reports these. The sport's own browser test sees the first three; `tests/pages/game-soccer.spec.ts` is the example.

- **The kind of score** in `constants.ts`, and whether its parts are called sets or games. With the wrong kind the score form has the wrong fields. Open the form and see the saved score in it.
- **The full names of two statistics, swapped** in `messages/en.json`. Give every statistic a different number and find each cell by its full name.
- **A limit between two statistics.** A column of made and attempted asks for its own; any other is missed in silence, and the server then refuses the number. Enter one too many.
- **A statistic the server calculates,** forgotten in the row's fragment and in the columns: nobody sees it.
- **The heading of each table,** when a sport has several: without its `sectionKey` in `categories.ts` they look alike.
- **The values a rule allows** in `src/features/game/game-rules.ts`. The schema only says "above 0". The tests of taking back a choice, in both game forms, list their choices by hand.
- **The colours** in `src/app/globals.css`. A test sees that they exist, not that they can be read or that the sport has its own. The foreground needs a contrast of 4.5:1 on its background. Look at the badge, a card and the icon, in light and in dark.
- **`docs/ux-walkthrough.md`.** It lists the sports in three places.

## Commands

```bash
npm run schema:sync        # from the backend's main; -- origin/<branch> for a branch
npm run typecheck          # generates first; if it misses a text that is there, delete tsconfig.tsbuildinfo
npm run lint
npm test
npx playwright test tests/pages/game    # every spec whose path starts like this, in all three browsers
```
