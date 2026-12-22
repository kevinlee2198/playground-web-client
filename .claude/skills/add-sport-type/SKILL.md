---
name: add-sport-type
description: Step-by-step guide for adding a new sport type to the Playground app. Use this skill whenever the user wants to add a new sport (e.g., volleyball, wiffleball, soccer, track & field, swimming) or asks about what's involved in supporting a new sport. Also trigger when the user mentions "new sport", "add sport", "sport type", or discusses expanding the app to cover additional sports. This includes adding per-player stats for an existing sport.
---

# Adding a New Sport Type

Adding a sport requires changes across the full stack of the frontend app: GraphQL operations, TypeScript types, constants, translations, CSS theming, UI components, forms, score display, and tests. This skill walks through every file and pattern involved.

## Pre-Flight Check: What Already Exists?

Before starting, determine what already exists for this sport. Many sports have partial support — the backend schema may already define the types, or basic game support may be in place without stats.

**Quick check sequence:**
1. Search `schema.graphqls` for the sport name — are types already defined?
2. Check `src/lib/constants.ts` — is the sport in `SportTypeConfig`? (The `SportType` enum itself is generated from the schema.)
3. Check `src/graphql/game.graphql` and `src/lib/types/game.ts` — are its metadata selected, and do its input types exist?
4. Check `src/components/game/sport-icon.tsx` — is the sport in the `sportPaths` lookup?
5. Check `src/components/game/score/game-score.tsx` — is there a case for this sport?
6. Check `src/components/game/create-game-form.tsx` — is there a branch for this sport?
7. Check `src/lib/stats/` — do `{sport}.graphql` and `{sport}.ts` exist?
8. Check `SPORT_CATEGORIES` in `src/lib/stats/categories.ts` — does the sport list any stat categories?

Skip any commits below where all items are already done. Report to the user what's done vs. what remains before starting implementation.

## Before You Start

Gather these details from the user (or research via web search if ambiguous):

1. **Sport name** — e.g., "Volleyball"
2. **Formats** — e.g., "Indoor 6v6" and "Beach 2v2"
3. **Participation model** — team-based or individual (per format)
4. **Team size limits** — max roster size per format (if team-based)
5. **Max participants** — how many teams/individuals compete in a game (usually 2)
6. **Scoring model** — how scores are tracked per participant. Look at the GraphQL schema (`schema.graphqls`) to understand existing patterns. Read the existing `ParticipantMetadata` types to see what patterns are already in use (simple score, set-based, game-based, etc.)
7. **Game configuration fields** — sport-specific settings on the game itself (periods, best-of-N, etc.)
8. **SVG icon** — add a Lucide-style 24x24 SVG icon to `public/sports/{sport}.svg` and inline its paths in `src/components/game/sport-icon.tsx`
9. **Color theme** — pick oklch values for the sport accent color. Follow the existing pattern in `src/app/globals.css`: a light tint for backgrounds and a deeper foreground variant. Choose a hue angle that feels natural for the sport and distinct from existing sports. Check the existing `--sport-*` variables to see which hue angles are taken.
10. **Per-player stats** — what stats should be tracked per player? This may not exist yet in the schema — check and ask.
    - **Single-category**: one flat set of stats per player (like basketball, pickleball)
    - **Multi-category**: multiple independent stat groups per player (like football's offensive/defensive/special teams), each with its own row fragment, query, and stats definition

## Commit Strategy

Split the work into logical commits so each one is reviewable in isolation and tells a clear story. Each commit grouping below is marked with a commit boundary.

Once `schema.graphqls` contains the sport, `npm run typecheck` fails wherever the code must handle every sport and doesn't yet. Use its errors as the to-do list; it passes from Commit 4 on. It does not see everything: the steps below mark what **nothing checks**.

---

## Commit 1: Data layer — schema, constants, types, fragments

Everything downstream depends on this foundation: enums, config records, input types, and GraphQL fragments. Group these together because they form a single coherent unit — "the new sport exists in the type system."

### 1. GraphQL Schema — `schema.graphqls`

`schema.graphqls` is a copy of the backend's schema, so hand edits are overwritten. Update it with `npm run schema:sync` (`-- <ref>` for a backend branch). If the types below are still missing, the backend doesn't define this sport yet; tell the user, because the client can't query it until it does.

**Confirm it has:**

- [ ] `enum {Sport}Format { ... }`, if the sport has formats
- [ ] `{Sport}GameMetadata` in `union GameMetadata`, and `{Sport}ParticipantMetadata` in `union ParticipantMetadata`
- [ ] `Create{Sport}GameInput`, `Create{Sport}GameMetadataInput`, `{Sport}GameMetadataInput` and `{Sport}ParticipantMetadataInput`
- [ ] A `{sport}` key in the `@oneOf` inputs `CreateGameInput`, `GameMetadataInput` and `ParticipantMetadataInput`
- [ ] `{SPORT_VALUE}` in `enum SportType`
- [ ] If the sport has stats: for each category, the `{Category}Stats` type, its connection type and its query

### 2. Config — `src/lib/constants.ts`

`SportType` and the format enums are generated into `src/graphql/enums.generated.ts` by `npm run generate`; never write them by hand.

- [ ] Spread the generated `{Sport}Format` into `SportFormat`
- [ ] Add entries to `SportFormatConfig` with `participation`, `maxTeamSize` (if team), and `maxParticipants`
- [ ] Add entry to `SportTypeConfig` with `formats`, `icon`, `bgClass`, `fgClass` and `washClass`. A sport without formats has `formats: []` and sets `participation`, `maxTeamSize` and `maxParticipants` here (see `BASEBALL`)
- [ ] Update `getFormatFromMetadata()` — add `{Sport}GameMetadata` to the parameter's union, and a case to the switch that reads the aliased format field (`{sport}Format`). A sport without formats needs only the union member
- [ ] In `src/lib/stats/categories.ts`, add `{SPORT}: []` to `SPORT_CATEGORIES`. The game page then shows no stats; Commit 5 fills it in

The compiler requires an entry for every sport in `SportTypeConfig` and `SPORT_CATEGORIES`, and for every format in `SportFormatConfig`.

**Naming conventions:**
- `SportType` values: `SCREAMING_SNAKE_CASE`
- `SportFormat` values: `SCREAMING_SNAKE_CASE`
- Aliased format field: `{sport}Format` in camelCase

### 3. TypeScript Types — `src/lib/types/game.ts`

Response types are generated from the fragments in step 4. Only the inputs are written by hand:

- [ ] Add `Create{Sport}GameInput` interface with `sportType: typeof SportType.{SPORT}` literal and sport-specific metadata
- [ ] Add to `CreateGameInput` union type: `| Create{Sport}GameInput`
- [ ] Add sport key to `UpdateGameInput.metadata`
- [ ] Add sport key to `ParticipantMetadataInput`

Create inputs use `sportType: typeof SportType.{SPORT}` as a literal discriminant.

### 4. GraphQL Fragments — `src/graphql/game.graphql`

- [ ] Add `... on {Sport}GameMetadata` to the `GameMetadata` fragment, with the format aliased (`{sport}Format: format`). Alias any other field whose type or nullability differs from another sport's field of the same name, as `bestOf` is
- [ ] Add `... on {Sport}ParticipantMetadata` to the `ParticipantMetadata` fragment with its score fields
- [ ] Run `npm run generate`. It rejects a misspelled or conflicting field, but **nothing checks** that you selected every field
- [ ] Make the same two additions to `gameMetadataFragment` and `participantMetadataFragment` in `src/lib/graphql-fragments.ts` (`__aliasFor` is the alias). The mutations in `src/app/[locale]/game/actions.ts` and `participant-actions.ts` still use them; skip this once those files are converted

**Commit message:** `feat: add {sport} sport type — schema, constants, types, fragments`

---

## Commit 2: Theme and visual identity — CSS, translations, icon, display components

This commit gives the sport its visual presence: colors, icon, and translated labels.

### 5. Translations — `messages/en.json`

- [ ] Add to `sports` object: `"{SPORT}": "Display Name"`
- [ ] Add format entries to `sportFormats` object
- [ ] If the sport has game-specific form fields not covered by existing keys, add them under `game.form`

A missing sport or format name does not compile. A key that no code uses fails `__tests__/lib/message-usage.test.ts`, so add stat keys with the stats in Commit 5.

### 6. CSS Theme — `src/app/globals.css`

- [ ] Add `--sport-{sport}` and `--sport-{sport}-foreground` to both `:root` and `.dark`
- [ ] Register them in the `@theme inline` block as `--color-sport-{sport}` and `--color-sport-{sport}-foreground`

**Nothing checks** that these match the class names in `SportTypeConfig`.

### 7. Sport Icon — `public/sports/`

- [ ] Add `{sport}.svg` icon file. Check if one already exists.

### 8. Inline Icon — `src/components/game/sport-icon.tsx`

- [ ] Add the SVG paths to the `sportPaths` lookup. It does not compile without an entry for every sport

**Commit message:** `feat: add {sport} theme — colors, translations, icon`

---

## Commit 3: Scoring — score display, score form, score block

### 9. Score Display — `src/components/game/score/game-score.tsx`

- [ ] Add a case to the `switch (sportType)` statement. The compiler requires a case for every sport. Reuse `SimpleScore` for simple numeric scores, or create a new component for unique scoring structures.
- [ ] If you reuse `SimpleScore`, add `{Sport}ParticipantMetadata` to `getSimpleScore()` in `src/components/game/score/simple-score.tsx`. **Nothing checks this**: without it the score is missing

### 10. Score Form — `src/components/game/scoreboard/`

- [ ] Create `{sport}-score-form.tsx` following the pattern of existing score forms in that directory.

### 11. Score Block — `src/components/game/game-score-block.tsx`

- [ ] Add a case to `renderScoreForm()` switch and import the new form. The compiler requires a case for every sport
- [ ] If the score is a list of sets or games, add a case to `savedSetCount()` and pass the form `bestOf` through `editableBestOf()`. **Nothing checks** `savedSetCount()`

**Commit message:** `feat: add {sport} scoring — display, form, score block`

---

## Commit 4: Game forms — create and update flows

### 12. Game Forms

**Create form — `src/components/game/create-game-form.tsx`:**
- [ ] Add a branch in `onSubmit` for the new sport type, before the final `else`, which builds a tennis game
- [ ] Add any new field to the form's `defaultValues`
- [ ] Add advanced option form fields if the sport has unique configuration

**Update form — `src/components/game/update-game-form.tsx`:**
- [ ] Update `buildDefaultValues()` for the new metadata type
- [ ] Add the sport's fields to the change detection (`original*` and `*Changed`). **Nothing checks this**
- [ ] Add a branch to the `input.metadata` construction. The compiler requires one for every sport
- [ ] Add advanced option form fields if needed

**Form schema — `src/components/game/game-form-fields.tsx`:**
- [ ] Add new form fields to `createGameFormSchema` and `updateGameFormSchema` if the sport introduces fields not covered by existing ones
- [ ] If the sport uses `bestOf`, add its valid values to the `.refine()` on `bestOf`. Do the same for any other shared field with different valid values

**Server actions — `src/app/[locale]/game/actions.ts`:**

This is a commonly missed step. The server actions build the actual GraphQL mutation inputs as untyped records, so **nothing checks** a forgotten field or branch: the value is silently dropped.

- [ ] **`createGame`**: Add a check for each metadata field no other sport has. `sportKey` is the lowercased `SportType`; change it only if the schema's key differs from that (a multi-word sport such as `TRACK_AND_FIELD`). **Important**: enum-valued fields must be wrapped in `new EnumType(value)`.
- [ ] **`updateGame`**: Add a branch for the new sport's metadata, with the same `EnumType` wrapping.

**Commit message:** `feat: add {sport} game forms — create and update`

---

## Commit 5: Stats (if applicable)

Per-player stats are a standalone feature that not all sports need. Keep this in its own commit so it can be skipped or deferred.

### Determine the stat model

Check the schema for how stats are structured:

- **Single-category** (one type per player per game): 1 fragment, 1 query, 1 stats definition
- **Multi-category** (multiple independent stat types per player per game): N of each, with the fragments in one `.graphql` file and the definitions in one `.ts` file

The instructions below use `{Category}` for the schema type's name without `Stats` (`Volleyball`, `FootballOffensive`), `{category}` for its camelCase form, and `{CATEGORY}` for its registry key (`VOLLEYBALL`, `FOOTBALL_OFFENSIVE`). For multi-category sports, repeat each step for each category.

Stats are read-only in the client for now. Entry arrives with the stats grid's editing piece, which will use the definition's `inputs` and `rules`; there are no forms or save actions to write.

### 13a. Row Fragments — `src/lib/stats/{sport}.graphql`

- [ ] One fragment per category, `{Category}StatsRow on {Category}Stats`, with `id`, `version`, `user { ...GameUser }` and every stat field. **Nothing checks** the fragment against the schema for a stat you left out
- [ ] Run `npm run generate`. The generated `{Category}StatsRowFragment` is the row type; write no stat types by hand

### 13b. Queries — `src/lib/stats/game-stats.graphql`

- [ ] One query per category, `Game{Category}Stats`, shaped like the others: `$gameId`, `$first`, `$after`, the field aliased as `stats`, and `pageInfo`

### 13c. Translation Keys — `messages/en.json`

A single-category sport uses the namespace `{sport}`; a multi-category one uses `{sport}.{name}` per category (e.g., `football.offensive`).

- [ ] Add the column headers, as abbreviations, under `game.stats.{namespace}`
- [ ] Add the full names under `game.stats.names.{namespace}`: one for every column, and one for each half of a made/attempted column
- [ ] For multi-category sports, add section headings under `game.stats.{sport}.sections`

A column without an abbreviation or a full name does not compile.

**Disambiguation:** If stats repeat across a category (e.g., "yards" and "touchdowns" in passing, rushing, and receiving), use distinct abbreviations — `"PASS YDS"`, `"RUSH YDS"`, `"REC YDS"` instead of `"YDS"` repeated. Otherwise column headers become indistinguishable.

### 13d. Stats Definition — `src/lib/stats/{sport}.ts`

There are no per-sport table components. Every sport renders through `StatsGrid` (`src/components/game/stats-grid/stats-grid.tsx`). Each stat category gets one definition, typed as `StatsDefinition<{Category}StatsRowFragment>` from `src/lib/stats/definition.ts` (see `src/lib/stats/volleyball.ts`):

```ts
export const {category}StatsDefinition: StatsDefinition<{Category}StatsRowFragment> = {
  category: "{CATEGORY}",
  namespace: "{sport}",
  defaultSort: "points",
  columns: [
    { kind: "field", key: "points", highlight: true },
    { kind: "field", key: "attackErrors" },
  ],
  inputs: { attackErrors: "count" },
  rules: [],
};
```

- [ ] Add the namespace to `StatsNamespace` in `src/lib/stats/definition.ts`
- [ ] `category` — the category's key in `STAT_CATEGORIES` (step 13e)
- [ ] `namespace` — the namespace from step 13c, without `game.stats.`
- [ ] `columns` in display order. Every stat field of the fragment appears in exactly one column that is not `computed`:
  - `{ kind: "field", key }` for a stat the server returns. `highlight: true` marks a headline stat: it gets a sort button and best-value highlighting. Optional `format` (`{ style: "percent" }` or `{ style: "decimal", digits }`)
  - `{ kind: "flag", key }` for a boolean stat
  - `{ kind: "madeAttempted", label, made, attempted }` for a "3/5" column
  - `{ kind: "computed", label, value, format? }` for a client-side computed column (percentages, averages, totals). These do NOT exist in the GraphQL schema
- [ ] `defaultSort` — the key of a `highlight: true` column (sorted descending), or `null`. The definitions test fails for a key without a sort button; which stat to choose is your call
- [ ] `inputs` — the kind of every field a person can enter: `count`, `signedYards` (may be negative), `innings` or `flag`. Leave out the fields the server computes
- [ ] `rules` — `pairRules([made, attempted], ...)` for each made/attempted pair a person can enter, plus any other limit between stats (`notMore`, `atMostOne`)
- [ ] A new kind of limit needs a new code in `StatRuleCode`. The backend must use the same name, and **nothing checks** that the two agree; tell the user which codes you added

Keys and column options are checked against the row type: a key that is not a nullable number (nullable boolean for `flag`) on the row, or a misspelled option, does not compile.

**Computed columns**: for a plain ratio use `ratioColumn(label, numerator, denominator, format)`. For anything else write `value` inline with `ratio(numerator, denominator)`, which returns `null` for a missing side or a zero denominator so the cell is blank.

Definitions hold only data and pure functions — no components or server actions — so other views can reuse them.

### 13e. Registry — `src/lib/stats/categories.ts` and `src/lib/stats/queries.ts`

In `categories.ts`:
- [ ] Add the row fragment to `StatsRowFragments`
- [ ] Add `{ definition, typeName, sectionKey }` to `STAT_CATEGORIES`. `typeName` is the schema type (`{Category}Stats`). `sectionKey` is `null` for a single-category sport; otherwise it is the section heading's message key, added to `SectionKey`
- [ ] List the sport's categories, in display order, in `SPORT_CATEGORIES`

In `queries.ts`:
- [ ] Add the generated `Game{Category}StatsDocument` to `STATS_QUERIES`. Keep documents out of `categories.ts`, which the browser loads

Once a category is in `StatsRowFragments`, `STAT_CATEGORIES` and `STATS_QUERIES` do not compile without it. A category missing from `SPORT_CATEGORIES` fails the definitions test. `game-stats.tsx`, `load-game-stats.ts` and the game page read the registry and need no change.

### 13f. Stats Tests

`__tests__/lib/stats/definitions.test.ts` and `selections.test.ts` pick up every registered category. In `definitions.test.ts`:
- [ ] List the fields the server computes in `SERVER_COMPUTED`
- [ ] Add fields whose input is not a `count` to `SIGNED_YARDS` or `FLAGS`, or extend `inputKind()`
- [ ] Add every rule that is not a made/attempted pair to the expected list of rules

Written by hand for each category; **nothing checks** that they exist:
- [ ] A case in `__tests__/components/game/stats-definitions.test.tsx` (headers, sortable headers, a row with values, nulls and zeros)
- [ ] The sport's headings in `__tests__/components/game/game-stats.test.tsx`: the "headings" cases for a single-category sport, `SECTIONS` for a multi-category one
- [ ] If a browser test shows the sport's stats, a `mock{Category}StatsRow(overrides)` factory in `tests/fixtures/mock-data/game-stats.ts`. Pass its rows to `answerGamePage(next, game, { {CATEGORY}: [...] })` from `tests/fixtures/game-answers.ts`

**Commit message:** `feat: add {sport} stats — fragments, queries, definitions, registry`

---

## Commit 6: Tests and verification

### 14. Tests

- [ ] `__tests__/components/game/sport-badge.test.tsx` — add the sport's name to the mocked messages and to `expected`
- [ ] `__tests__/[locale]/settings/games-settings-form.test.tsx` — add it to the list of sports, in the schema's order
- [ ] `__tests__/lib/constants.test.ts` — add new formats to the `SportFormat` list
- [ ] `__tests__/components/game/game-score-block.test.tsx` — mock the new score form and test that the block opens it
- [ ] Add tests for the new score form, and for the score display if you wrote one (in `__tests__/components/game/score/`)
- [ ] `__tests__/[locale]/game/actions.test.ts` — test that `createGame` and `updateGame` send the sport's metadata, since the compiler does not check it
- [ ] Browser tests build a game of the sport with `mockGame({ sportType, metadata })` from `tests/fixtures/mock-data/games.ts`
- [ ] Add the sport to the tables in `docs/ux-walkthrough.md` and, if it has stats, `docs/authorization.md`

### 15. Verify

- [ ] `npm run typecheck` — catches every place that must handle all sports and doesn't
- [ ] `npm run build` — production build
- [ ] `npm run lint` — catches lint violations
- [ ] `npm test` — ensures existing tests pass
- [ ] Create, update and score a game of the sport in the running app, and look again at each place marked **nothing checks**

**Commit message:** `test: add {sport} tests and verify build`

---

## Architecture Notes

**Why format fields are aliased:**
GraphQL union types can have fields with the same name (`format`) but different enum types across members. When querying all members of the `GameMetadata` union in one query, these conflict. The `GameMetadata` fragment resolves this by aliasing each to `{sport}Format`. The `getFormatFromMetadata()` function in `constants.ts` normalizes these back to a single `SportFormat` value.

**Scoring model pattern:**
The participant metadata follows a `@oneOf` input pattern in GraphQL — exactly one sport key is provided. In TypeScript, `ParticipantMetadataInput` has optional keys for each sport. The score form components produce the right key for their sport type.

**Simple vs. complex scoring:**
If the new sport uses a simple numeric score, most of the score infrastructure can be reused — `SimpleScore` for display and a basic two-field form. Only create new components if the scoring model is structurally different from existing ones.

**Where stats live:**
A sport's fragments and definitions are in `src/lib/stats/{sport}.graphql` and `{sport}.ts`. The queries are in `game-stats.graphql`, and `queries.ts` maps each category to its document. `categories.ts` is the registry everything else reads.

**Multi-category stats:**
Sports with multiple independent stat categories (like football's offensive/defensive/special teams) get one fragment, query and definition per category, all rendered by the shared `StatsGrid`. `GameStats` puts each category under its `sectionKey` heading with one collapsible grid per team, and hides a category without stats from anyone who can't enter them.

**Live updates:**
Only basketball stats arrive over the live game subscription (`BasketballStatsSavedEvent` in `game-live-reducer.ts`). Another sport's stats update when the page's data is loaded again, unless the backend adds an event for them.
