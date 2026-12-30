import { createStatEntry, type SaveAnswer } from "@/features/stats/stats-grid/stat-entry";
import type { Entries } from "@/features/stats/stats-grid/entering";
import { createStatsStore } from "@/features/stats/stats-grid/stats-store";
import type { StatCategoryKey, StatsFragment } from "@/features/stats/categories";
import { describe, expect, it, vi } from "vitest";
import { mockBasketballStatsRow } from "../../../../tests/fixtures/mock-data/game-stats";

type Row = StatsFragment<"BASKETBALL">;
type Answer = SaveAnswer<"BASKETBALL">;

const NO_ANSWER: Answer = { kind: "noAnswer" };
const REFUSED: Answer = { kind: "refused" };

const saved = (...rows: Row[]): Answer => ({ kind: "saved", rows });
const typed = (value: number | null) => ({ shown: value, send: { set: value } });
const counted = (shown: number, add: number) => ({ shown, send: { add } });

function row(athleteId: string, version: number, values: Partial<Row> = {}): Row {
  return mockBasketballStatsRow({
    id: `row of ${athleteId}`,
    version,
    athlete: { id: athleteId },
    ...values,
  });
}

function setUp(...rows: Row[]) {
  const stats = createStatsStore({ BASKETBALL: rows });
  const requests: { id: string; entries: Entries; resolve: (answer: Answer) => void }[] = [];
  const entry = createStatEntry(
    stats,
    (_category, id, entries) =>
      new Promise((resolve) => {
        requests.push({ id, entries, resolve: resolve as (answer: Answer) => void });
      }),
  );
  entry.keepOnly(new Set(["ann", "ben"]));

  return {
    stats,
    requests,
    sent: () => requests.map(({ entries }) => entries),
    async answer(answer: Answer) {
      requests.at(-1)!.resolve(answer);
      await new Promise((resolve) => setTimeout(resolve));
    },
    event: (...next: Row[]) => stats.swap({ BASKETBALL: next }),
    enter: (athleteId: string, field: string, value: number | null) =>
      entry.enter("BASKETBALL", athleteId, field, value),
    tap: (field: string, by: 1 | -1 = 1) => entry.tap("BASKETBALL", "ann", field, by),
    retry: () => entry.goOn("BASKETBALL"),
    keepOnly: (...athleteIds: string[]) => [...entry.keepOnly(new Set(athleteIds))],
    shown: (field = "assists") => entry.shown("BASKETBALL", "ann", field),
    problems: (athleteId = "ann") => entry.problems("BASKETBALL", athleteId),
    entering: () => entry.get("BASKETBALL"),
    state: () => entry.get("BASKETBALL").request?.state,
    onChange: (listener: () => void) => entry.subscribe("BASKETBALL", listener),
  };
}

describe("two people, one cell that starts at 3", () => {
  it("shows my number while mine is saved, and after it", async () => {
    const grid = setUp(row("ann", 1, { assists: 3 }));

    grid.enter("ann", "assists", 7);
    expect(grid.shown()).toBe(7);
    expect(grid.state()).toBe("sending");

    grid.event(row("ann", 2, { assists: 5 }));
    expect(grid.shown()).toBe(7);

    grid.event(row("ann", 3, { assists: 7 }));
    await grid.answer(saved(row("ann", 3, { assists: 7 })));

    expect(grid.shown()).toBe(7);
    expect(grid.entering()).toEqual({ unsaved: {}, request: null });
  });

  it("shows theirs when mine was stored first", async () => {
    const grid = setUp(row("ann", 1, { assists: 3 }));
    grid.enter("ann", "assists", 7);

    grid.event(row("ann", 2, { assists: 7 }));
    grid.event(row("ann", 3, { assists: 5 }));
    await grid.answer(saved(row("ann", 2, { assists: 7 })));

    expect(grid.shown()).toBe(5);
  });

  it.each([NO_ANSWER, REFUSED])("keeps my number when it was not saved, whatever arrives, and does not send it by itself: $kind", async (answer) => {
    const grid = setUp(row("ann", 1, { assists: 3 }));
    grid.enter("ann", "assists", 7);
    await grid.answer(answer);

    grid.event(row("ann", 2, { assists: 5 }));

    expect(grid.shown()).toBe(7);
    expect(grid.state()).toBe(answer.kind);
    expect(grid.requests).toHaveLength(1);
  });

  it("sends the same request with the same id on Retry", async () => {
    const grid = setUp(row("ann", 1, { assists: 3 }));
    grid.tap("assists");
    await grid.answer(NO_ANSWER);

    grid.retry();
    expect(grid.state()).toBe("sending");
    const [first, second] = grid.requests;
    expect(second.id).toBe(first.id);
    expect(second.entries).toEqual({ ann: { assists: counted(4, 1) } });

    await grid.answer(saved(row("ann", 2, { assists: 4 })));
    expect(grid.shown()).toBe(4);
    expect(grid.requests).toHaveLength(2);
  });
});

it("adds up three quick taps while someone adds one", async () => {
  const grid = setUp(row("ann", 1, { assists: 5 }));
  const seen = [1, 2, 3].map(() => {
    grid.tap("assists");
    return grid.shown();
  });
  expect(seen).toEqual([6, 7, 8]);

  grid.event(row("ann", 2, { assists: 6 }));
  grid.event(row("ann", 3, { assists: 7 }));
  await grid.answer(saved(row("ann", 3, { assists: 7 })));
  expect(grid.shown()).toBe(8);

  await grid.answer(saved(row("ann", 4, { assists: 9 })));
  expect(grid.shown()).toBe(9);
  expect(grid.sent()).toEqual([
    { ann: { assists: counted(6, 1) } },
    { ann: { assists: counted(8, 2) } },
  ]);
});

it("saves two categories side by side", () => {
  const sent: StatCategoryKey[] = [];
  const entry = createStatEntry(createStatsStore(null), (category) => {
    sent.push(category);
    return new Promise(() => {});
  });

  entry.enter("BASEBALL_BATTING", "ann", "hits", 1);
  entry.enter("BASEBALL_FIELDING", "ann", "errors", 1);

  expect(sent).toEqual(["BASEBALL_BATTING", "BASEBALL_FIELDING"]);
});

describe("an answer", () => {
  it("takes an event that comes before the answer", async () => {
    const grid = setUp(row("ann", 1, { assists: 3 }));
    const rowChanged = vi.fn();
    grid.stats.subscribeRow("BASKETBALL", "ann", rowChanged);
    grid.enter("ann", "assists", 7);

    grid.event(row("ann", 2, { assists: 7 }));
    expect(grid.entering().request?.entries).toEqual({ ann: { assists: typed(7) } });

    await grid.answer(saved(row("ann", 2, { assists: 7 })));
    expect(grid.shown()).toBe(7);
    expect(rowChanged).toHaveBeenCalledTimes(1);
  });

  it("never steps back to the old number when it comes before the event", async () => {
    const grid = setUp(row("ann", 1, { assists: 3 }));
    grid.enter("ann", "assists", 7);
    const seen: unknown[] = [];
    grid.onChange(() => seen.push(grid.shown()));
    grid.stats.subscribeCategory("BASKETBALL", () => seen.push(grid.shown()));

    await grid.answer(saved(row("ann", 2, { assists: 7 })));

    expect(new Set(seen)).toEqual(new Set([7]));
  });

  it("settles a cleared cell of a player without a row", async () => {
    const grid = setUp();
    grid.enter("ann", "assists", null);

    await grid.answer(saved());

    expect(grid.shown()).toBeNull();
    expect(grid.entering().request).toBeNull();
    expect(grid.requests).toHaveLength(1);
  });

  it("puts no row of a removed player back", async () => {
    const grid = setUp(row("ann", 1), row("ben", 1));
    grid.enter("ann", "assists", 7);
    grid.enter("ben", "assists", 2);
    grid.event(row("ben", 1));
    grid.keepOnly("ben");

    await grid.answer(saved(row("ann", 2, { assists: 7 })));

    expect(grid.stats.getRow("BASKETBALL", "ann")).toBeUndefined();
  });
});

describe("what waits", () => {
  it('sends numbers typed after "no answer" once that request is answered', async () => {
    const grid = setUp(row("ann", 1));
    grid.enter("ann", "assists", 7);
    await grid.answer(NO_ANSWER);

    grid.enter("ann", "steals", 2);
    expect(grid.sent()).toEqual([{ ann: { assists: typed(7) } }, { ann: { assists: typed(7) } }]);

    await grid.answer(saved(row("ann", 2, { assists: 7 })));
    expect(grid.sent()[2]).toEqual({ ann: { steals: typed(2) } });
    const [first, retried, next] = grid.requests.map(({ id }) => id);
    expect(retried).toBe(first);
    expect(next).not.toBe(first);
  });

  it("sends a refused number again under a new id, together with newer ones", async () => {
    const grid = setUp(row("ann", 1));
    grid.enter("ann", "assists", 7);
    await grid.answer(REFUSED);
    expect(grid.state()).toBe("refused");
    expect(grid.shown()).toBe(7);

    grid.enter("ann", "steals", 2);

    expect(grid.sent()[1]).toEqual({ ann: { assists: typed(7), steals: typed(2) } });
    expect(grid.requests[1].id).not.toBe(grid.requests[0].id);
  });

  it("keeps a bad row back and saves the others", () => {
    const grid = setUp(row("ann", 1, { twoPointersAttempted: 5 }), row("ben", 1));

    grid.enter("ann", "twoPointersMade", 6);
    expect(grid.requests).toHaveLength(0);
    expect(Object.keys(grid.problems())).toEqual(["twoPointersMade"]);

    grid.enter("ben", "assists", 2);
    expect(grid.sent()).toEqual([{ ben: { assists: typed(2) } }]);
    expect(grid.entering().unsaved).toEqual({ ann: { twoPointersMade: typed(6) } });
  });

  it("sends a number that was held back once someone else's change makes it right", () => {
    const grid = setUp(row("ann", 1, { twoPointersAttempted: 5 }));
    grid.enter("ann", "twoPointersMade", 6);

    grid.event(row("ann", 2, { twoPointersAttempted: 6 }));

    expect(grid.sent()).toEqual([{ ann: { twoPointersMade: typed(6) } }]);
  });

  it.each([true, false])(
    "does not count my tap twice in a rule when its event comes before the answer: %s",
    async (isAnswered) => {
      const grid = setUp(row("ann", 1, { twoPointersMade: 4, twoPointersAttempted: 5 }));
      grid.tap("twoPointersMade");
      const stored = row("ann", 2, { twoPointersMade: 5, twoPointersAttempted: 6 });
      grid.event(stored);

      grid.enter("ann", "twoPointersAttempted", 5);
      expect(grid.problems()).toEqual({});

      if (!isAnswered) {
        await grid.answer(NO_ANSWER);
        expect(grid.problems()).toEqual({});
        grid.retry();
      }
      await grid.answer(saved(stored));
      expect(grid.sent().at(-1)).toEqual({ ann: { twoPointersAttempted: typed(5) } });
    },
  );
});

describe("+ and − on a made shot", () => {
  const made = "twoPointersMade";
  const attempted = "twoPointersAttempted";
  const shots = (values: Partial<Row>) => setUp(row("ann", 1, values));

  it.each([
    ["the first shot", {}, 1, [1, 1]],
    ["one more", { [made]: 5, [attempted]: 5 }, 1, [6, 6]],
    ["one after only misses", { [attempted]: 3 }, 1, [1, 4]],
    ["one taken back", { [made]: 5, [attempted]: 9 }, -1, [4, 8]],
  ] as const)("counts the attempt too, both in one save: %s", (_what, values, by, [make, attempt]) => {
    const grid = shots(values);

    grid.tap(made, by);

    expect(grid.sent()).toEqual([
      { ann: { [made]: counted(make, by), [attempted]: counted(attempt, by) } },
    ]);
  });

  it.each([1, -1] as const)("leaves attempts alone that nobody keeps: %d", (by) => {
    const grid = shots({ [made]: 5 });

    grid.tap(made, by);

    expect(grid.sent()).toEqual([{ ann: { [made]: counted(5 + by, by) } }]);
  });

  it("does nothing on − when there is no made shot", () => {
    const grid = shots({ [made]: 0, [attempted]: 3 });

    grid.tap(made, -1);

    expect(grid.requests).toHaveLength(0);
  });

  it("does not count a made shot with an attempt", () => {
    const grid = shots({ [made]: 1, [attempted]: 3 });

    grid.tap(attempted);

    expect(grid.sent()).toEqual([{ ann: { [attempted]: counted(4, 1) } }]);
  });

  it("goes back to where it was after a + that was a mistake", () => {
    const grid = shots({ [made]: 5, [attempted]: 9 });
    grid.enter("ben", "assists", 1);

    grid.tap(made);
    grid.tap(made, -1);

    expect(grid.entering().unsaved).toEqual({});
  });

  it("leaves the attempts alone while more shots are typed than attempts, so that − can put it right", () => {
    const grid = shots({ [attempted]: 3 });
    grid.enter("ann", made, 5);

    grid.tap(made, -1);
    grid.tap(made, -1);

    expect(grid.sent()).toEqual([{ ann: { [made]: typed(3) } }]);
  });

  it.each([
    ["alone", 0, 3],
    ["but not another attempt that was taken back", 1, 2],
  ])("keeps the attempt when a refused − cannot take the shot: %s", async (_what, taps, attempts) => {
    const grid = shots({ [made]: 1, [attempted]: 3 });
    grid.enter("ben", "assists", 1);
    grid.tap(made, -1);
    for (let tap = 0; tap < taps; tap += 1) grid.tap(attempted, -1);
    await grid.answer(saved(row("ben", 1, { assists: 1 })));
    await grid.answer(REFUSED);

    grid.event(row("ann", 2, { [made]: 0, [attempted]: 3 }), row("ben", 1, { assists: 1 }));

    expect(grid.shown(made)).toBe(0);
    expect(grid.shown(attempted)).toBe(attempts);
    expect(grid.state()).toBe(taps === 0 ? undefined : "refused");
  });

  it("sends no attempt for a waiting − that cannot take the shot any more", async () => {
    const grid = shots({ [made]: 1, [attempted]: 3 });
    grid.enter("ben", "assists", 1);
    grid.tap(made, -1);

    grid.event(row("ann", 2, { [made]: 0, [attempted]: 3 }));
    await grid.answer(saved(row("ben", 1, { assists: 1 })));

    expect(grid.shown(attempted)).toBe(3);
    expect(grid.requests).toHaveLength(1);
  });

  it("keeps attempts that were typed after a − that cannot take the shot", async () => {
    const grid = shots({ [made]: 1, [attempted]: 3 });
    grid.enter("ben", "assists", 1);
    grid.tap(made, -1);
    grid.enter("ann", attempted, 8);

    grid.event(row("ann", 2, { [made]: 0, [attempted]: 3 }));
    await grid.answer(saved(row("ben", 1, { assists: 1 })));

    expect(grid.sent()[1]).toEqual({ ann: { [attempted]: typed(8) } });
  });
});

it.each([
  ["SOCCER", "shotsOnTarget", "shots"],
  ["FOOTBALL_OFFENSIVE", "completions", "passAttempts"],
  ["FOOTBALL_SPECIAL_TEAMS", "fieldGoalsMade", "fieldGoalsAttempted"],
  ["TENNIS", "firstServesIn", "firstServeAttempts"],
] as const)("a + counts for both halves of a pair in %s", (category, made, attempted) => {
  const sent: Entries[] = [];
  const entry = createStatEntry(createStatsStore(null), (_category, _id, entries) => {
    sent.push(entries);
    return new Promise(() => {});
  });

  entry.tap(category, "ann", made, 1);

  expect(sent).toEqual([{ ann: { [made]: counted(1, 1), [attempted]: counted(1, 1) } }]);
});

describe("a − that someone else's change has made impossible", () => {
  const taken = row("ann", 2, { assists: 0 });

  it.each(["before", "after"])("is dropped when it is refused, the true number coming %s the answer", async (when) => {
    const grid = setUp(row("ann", 1, { assists: 3 }));
    grid.tap("assists", -1);
    grid.tap("assists", -1);
    if (when === "before") grid.event(taken);
    await grid.answer(REFUSED);
    if (when === "after") {
      expect(grid.state()).toBe("refused");
      grid.event(taken);
    }

    expect(grid.shown()).toBe(0);
    expect(grid.entering()).toEqual({ unsaved: {}, request: null });
    expect(grid.requests).toHaveLength(1);
  });

  it("takes nothing else of the refused save with it, and sends nothing by itself", async () => {
    const grid = setUp(row("ann", 1, { assists: 1, steals: 4 }), row("ben", 1));
    grid.enter("ben", "steals", 9);
    grid.tap("assists", -1);
    grid.tap("steals");
    grid.enter("ben", "assists", 2);
    await grid.answer(saved(row("ben", 2, { steals: 9 })));
    await grid.answer(REFUSED);

    grid.event(row("ann", 2, { assists: 0, steals: 4 }), row("ben", 2, { steals: 9 }));

    expect(grid.entering().request?.entries).toEqual({
      ann: { steals: counted(5, 1) },
      ben: { assists: typed(2) },
    });
    expect(grid.state()).toBe("refused");
    expect(grid.requests).toHaveLength(2);
  });

  it("is dropped while it waits behind another save", async () => {
    const grid = setUp(row("ann", 1, { assists: 1 }));
    grid.enter("ben", "steals", 9);
    grid.tap("assists", -1);

    grid.event(taken);
    expect(grid.problems()).toEqual({});
    expect(grid.shown()).toBe(0);

    await grid.answer(saved(row("ben", 1, { steals: 9 })));
    expect(grid.requests).toHaveLength(1);
  });

  it("stays while the number typed before it is on its way", async () => {
    const grid = setUp(row("ann", 1, { assists: 0 }));
    grid.enter("ann", "assists", 5);
    grid.tap("assists", -1);

    grid.event(row("ann", 2, { assists: 0, steals: 1 }));
    await grid.answer(saved(row("ann", 3, { assists: 5, steals: 1 })));

    expect(grid.shown()).toBe(4);
    expect(grid.sent()[1]).toEqual({ ann: { assists: counted(4, -1) } });
  });

  it("is dropped when only the answer to the save before it brings the true number", async () => {
    const grid = setUp(row("ann", 1, { assists: 3 }));
    grid.tap("assists", -1);
    grid.tap("assists", -1);

    await grid.answer(saved(taken));

    expect(grid.shown()).toBe(0);
    expect(grid.entering()).toEqual({ unsaved: {}, request: null });
    expect(grid.requests).toHaveLength(1);
  });

  it("stays in a save without an answer, which may have been stored", async () => {
    const grid = setUp(row("ann", 1, { assists: 1 }));
    grid.tap("assists", -1);
    await grid.answer(NO_ANSWER);

    grid.event(taken);
    grid.retry();

    expect(grid.requests[1].id).toBe(grid.requests[0].id);
    expect(grid.sent()[1]).toEqual(grid.sent()[0]);
  });
});

describe("a player who may no longer be entered for", () => {
  it("drops a removed player from the waiting request and from what is unsent", async () => {
    const grid = setUp();
    grid.enter("ben", "steals", 1);
    grid.enter("ann", "assists", 7);
    grid.enter("ben", "assists", 2);
    await grid.answer(REFUSED);
    grid.retry();
    grid.enter("ann", "steals", 3);
    await grid.answer(NO_ANSWER);
    const { id } = grid.entering().request!;

    grid.keepOnly("ben");

    expect(grid.entering()).toEqual({
      unsaved: {},
      request: {
        id,
        state: "noAnswer",
        entries: { ben: { steals: typed(1), assists: typed(2) } },
      },
    });
  });

  it.each([NO_ANSWER, REFUSED])(
    "gives up a waiting request with nothing left in it, and sends the rest: $kind",
    async (answer) => {
      const grid = setUp();
      grid.enter("ann", "assists", 7);
      grid.enter("ben", "assists", 2);
      await grid.answer(answer);

      grid.keepOnly("ben");

      expect(grid.requests).toHaveLength(2);
      expect(grid.sent()[1]).toEqual({ ben: { assists: typed(2) } });
      expect(grid.requests[1].id).not.toBe(grid.requests[0].id);
    },
  );

  it.each([saved(), NO_ANSWER, REFUSED])(
    "does not send a second request while one is out, also when its only player left, and goes on with the rest when it ends: $kind",
    async (answer) => {
      const grid = setUp();
      grid.enter("ann", "assists", 7);
      grid.enter("ben", "assists", 2);

      grid.keepOnly("ben");
      grid.enter("ben", "steals", 1);
      expect(grid.requests).toHaveLength(1);

      await grid.answer(answer);
      expect(grid.sent()[1]).toEqual({ ben: { assists: typed(2), steals: typed(1) } });

      await grid.answer(saved());
      expect(grid.entering()).toEqual({ unsaved: {}, request: null });
      expect(grid.requests).toHaveLength(2);
    },
  );

  it.each<[string, Answer | null, string[]]>([
    ["what waits behind a save, but not what is in it", null, ["ben"]],
    ["what is in a request without an answer, and what waits behind it", NO_ANSWER, ["ann", "ben"]],
    ["nobody after a refusal, which was already told", REFUSED, []],
  ])("names those who lost numbers without being told: %s", async (_what, answer, expected) => {
    const grid = setUp();
    grid.enter("ann", "assists", 7);
    grid.enter("ben", "assists", 2);
    if (answer) await grid.answer(answer);

    expect(grid.keepOnly().sort()).toEqual(expected);
    expect(grid.keepOnly()).toEqual([]);
  });
});
