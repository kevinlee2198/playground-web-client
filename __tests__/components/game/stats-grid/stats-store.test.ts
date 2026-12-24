import {
  createStatsStore,
  type StatsStore,
  type StatsStoreSnapshot,
} from "@/components/game/stats-grid/stats-store";
import type { StatsRows } from "@/lib/stats/categories";
import { describe, expect, it, vi } from "vitest";
import {
  mockBasketballStatsRow,
  mockTennisStatsRow,
} from "../../../../tests/fixtures/mock-data/game-stats";
import { mockUserRef } from "../../../../tests/fixtures/mock-data/games";

type Row = StatsRows<"BASKETBALL">[number];

function row(userId: string, values: Partial<Row> = {}): Row {
  return { ...mockBasketballStatsRow(values), user: mockUserRef(userId, userId) };
}

function snapshot(
  rows: Row[] | null | undefined,
  { revision = 1, roster = ["alice", "bob"] } = {},
): StatsStoreSnapshot {
  return {
    revision,
    rosterUserIds: new Set(roster),
    stats: rows === undefined ? {} : { BASKETBALL: rows },
  };
}

function storeWith(...args: Parameters<typeof snapshot>) {
  const store = createStatsStore(snapshot(...args));
  return {
    ...store,
    pointsOf: (userId: string) => store.getRow("BASKETBALL", userId)?.server?.points,
    save: (...rows: Row[]) => store.applySaved("BASKETBALL", { rows }),
  };
}

describe("which of two rows of a player wins", () => {
  it.each([
    ["a higher version of the same row", { id: "5", version: 3 }, 20],
    ["a lower version of the same row", { id: "5", version: 1 }, 10],
    ["the same version of the same row", { id: "5", version: 2 }, 10],
    ["a row made later, whatever its version", { id: "10", version: 0 }, 20],
    ["a row made earlier, whatever its version", { id: "4", version: 9 }, 10],
  ])("%s", (_what, key, expected) => {
    const store = storeWith([row("alice", { id: "5", version: 2, points: 10 })]);

    store.save(row("alice", { ...key, points: 20 }));

    expect(store.pointsOf("alice")).toBe(expected);
  });

  it("compares ids as numbers: 10 is after 9, although not as text", () => {
    const store = storeWith([row("alice", { id: "9", points: 9 })]);

    store.save(row("alice", { id: "10", points: 10 }));
    store.save(row("alice", { id: "9", version: 5, points: 9 }));

    expect(store.pointsOf("alice")).toBe(10);
  });

  it("tells apart ids too large for a number", () => {
    const store = storeWith([row("alice", { id: "9007199254740992", points: 1 })]);

    store.save(row("alice", { id: "9007199254740993", points: 2 }));

    expect(store.pointsOf("alice")).toBe(2);
  });
});

describe("a snapshot", () => {
  it("adds and renews rows, and deletes none when it is page data", () => {
    const store = storeWith([row("alice", { points: 10 })]);

    store.applySnapshot(snapshot([row("bob", { points: 5 })]));
    store.applySnapshot(snapshot([]));

    expect(store.pointsOf("alice")).toBe(10);
    expect(store.pointsOf("bob")).toBe(5);
  });

  it("does not overwrite a newer row that came live", () => {
    const store = storeWith([row("alice", { version: 1, points: 10 })]);
    store.save(row("alice", { version: 3, points: 30 }));

    store.applySnapshot(snapshot([row("alice", { version: 2, points: 20 })], { revision: 2 }));

    expect(store.pointsOf("alice")).toBe(30);
  });

  it("is dropped with its rows and its roster when its revision is lower", () => {
    const store = storeWith([row("alice", { points: 10 })], { revision: 5 });

    store.applySnapshot(
      snapshot([row("alice", { version: 9, points: 99 }), row("bob")], {
        revision: 4,
        roster: ["bob"],
      }),
    );

    expect(store.pointsOf("alice")).toBe(10);
    expect(store.getRow("BASKETBALL", "bob")).toBeUndefined();
  });

  it("is applied when its revision is the same", () => {
    const store = storeWith([], { revision: 5 });

    store.applySnapshot(snapshot([row("alice", { points: 1 })], { revision: 5 }));

    expect(store.pointsOf("alice")).toBe(1);
  });

  it("brings only rows of players on its own roster, the first one included", () => {
    const store = storeWith([row("alice"), row("carol")], { roster: ["alice"] });

    store.applySnapshot(snapshot([row("bob")], { roster: ["alice"] }));

    expect(store.getServerRows("BASKETBALL").map(({ user }) => user.id)).toEqual(["alice"]);
  });
});

describe("a catch-up", () => {
  const alice = row("alice", { id: "5", points: 10 });
  const bob = row("bob", { id: "6" });

  function startCatchUp(store: StatsStore) {
    const apply = store.startCatchUp();
    return (...args: Parameters<typeof snapshot>) => apply(snapshot(...args));
  }

  it("takes away a row that was held when its read began and is not in it, and tells its listeners", () => {
    const store = storeWith([alice, bob]);
    const catchUp = startCatchUp(store);
    const heard = { alice: vi.fn(), bob: vi.fn(), basketball: vi.fn() };
    store.subscribeRow("BASKETBALL", "alice", heard.alice);
    store.subscribeRow("BASKETBALL", "bob", heard.bob);
    store.subscribeCategory("BASKETBALL", heard.basketball);

    catchUp([bob]);

    expect(store.getServerRows("BASKETBALL")).toEqual([bob]);
    expect(heard.alice).toHaveBeenCalledTimes(1);
    expect(heard.bob).not.toHaveBeenCalled();
    expect(heard.basketball).toHaveBeenCalledTimes(1);
  });

  it("keeps a row that came live during its read", () => {
    const store = storeWith([]);
    const catchUp = startCatchUp(store);
    store.save(row("alice", { id: "7", points: 20 }));

    catchUp([]);

    expect(store.pointsOf("alice")).toBe(20);
  });

  it("keeps a row that replaced the held one during its read", () => {
    const store = storeWith([alice, bob]);
    const catchUp = startCatchUp(store);
    store.save(row("alice", { id: "7", points: 20 }));

    catchUp([bob]);

    expect(store.pointsOf("alice")).toBe(20);
  });

  it("goes by what was held at its own start, although another one started later", () => {
    const store = storeWith([]);
    const catchUp = startCatchUp(store);
    store.save(alice);
    const laterCatchUp = startCatchUp(store);

    catchUp([]);
    expect(store.pointsOf("alice")).toBe(10);

    laterCatchUp([]);
    expect(store.pointsOf("alice")).toBeUndefined();
  });

  it("tells a player's listeners once when its read has another row for them", () => {
    const store = storeWith([alice]);
    const catchUp = startCatchUp(store);
    const onAlice = vi.fn();
    store.subscribeRow("BASKETBALL", "alice", onAlice);

    catchUp([row("alice", { id: "7", points: 20 })]);

    expect(store.pointsOf("alice")).toBe(20);
    expect(onAlice).toHaveBeenCalledTimes(1);
  });

  it("takes nothing away from a category that could not be read", () => {
    const store = storeWith([alice, bob]);
    const catchUp = startCatchUp(store);

    catchUp(null);

    expect(store.pointsOf("alice")).toBe(10);
  });

  it("takes nothing away when its revision is lower", () => {
    const store = storeWith([alice, bob]);
    const catchUp = startCatchUp(store);

    catchUp([], { revision: 0 });

    expect(store.pointsOf("alice")).toBe(10);
  });

  it("keeps a row its read has, although the player is not on its roster yet", () => {
    const carol = row("carol", { points: 4 });
    const store = storeWith([]);
    store.save(carol);
    const catchUp = startCatchUp(store);

    catchUp([carol]);

    expect(store.pointsOf("carol")).toBe(4);
  });

  it("tells a held row from a live row of another category with the same id", () => {
    const store = storeWith([alice]);
    const apply = store.startCatchUp();
    const tennis = { ...mockTennisStatsRow({ id: "5" }), user: mockUserRef("alice", "alice") };
    store.applySaved("TENNIS", { rows: [tennis] });

    apply({ ...snapshot([]), stats: { BASKETBALL: [], TENNIS: [] } });

    expect(store.getServerRows("TENNIS")).toEqual([tennis]);
  });
});

describe("a roster change", () => {
  it("drops the rows of a removed player", () => {
    const store = storeWith([row("alice"), row("bob")]);

    store.applySnapshot(snapshot(undefined, { revision: 2, roster: ["bob"] }));

    expect(store.getServerRows("BASKETBALL").map(({ user }) => user.id)).toEqual(["bob"]);
  });

  it("lets a player who rejoins come back with an old or a new row", () => {
    const store = storeWith([row("alice", { id: "5", version: 3 })]);
    store.applySnapshot(snapshot(undefined, { revision: 2, roster: [] }));

    store.applySnapshot(snapshot([row("alice", { id: "5", version: 3, points: 7 })], { revision: 3 }));

    expect(store.pointsOf("alice")).toBe(7);
  });

  it("keeps a live row that came before the roster with its player", () => {
    const store = storeWith([]);
    store.save(row("carol", { points: 4 }));

    store.applySnapshot(snapshot(undefined, { revision: 2 }));
    store.applySnapshot(snapshot(undefined, { revision: 3, roster: ["alice", "bob", "carol"] }));

    expect(store.pointsOf("carol")).toBe(4);
  });
});

describe("a read that failed", () => {
  it("is not the same as a read without rows", () => {
    expect(storeWith(null).isReadFailed("BASKETBALL")).toBe(true);
    expect(storeWith([]).isReadFailed("BASKETBALL")).toBe(false);
    expect(storeWith(undefined).isReadFailed("BASKETBALL")).toBe(false);
  });

  it("ends with the next read that works, and keeps rows that came live meanwhile", () => {
    const store = storeWith(null);
    store.save(row("alice", { version: 2, points: 20 }));
    expect(store.isReadFailed("BASKETBALL")).toBe(true);

    store.applySnapshot(snapshot([row("alice", { version: 1, points: 10 })]));

    expect(store.isReadFailed("BASKETBALL")).toBe(false);
    expect(store.pointsOf("alice")).toBe(20);
  });

  it("does not take away rows that were read before", () => {
    const store = storeWith([row("alice", { points: 10 })]);

    store.applySnapshot(snapshot(null, { revision: 2 }));

    expect(store.isReadFailed("BASKETBALL")).toBe(false);
    expect(store.pointsOf("alice")).toBe(10);
  });
});

describe("who is told", () => {
  function watched() {
    const store = storeWith([row("alice"), row("bob")]);
    const heard = { alice: vi.fn(), bob: vi.fn(), basketball: vi.fn(), tennis: vi.fn() };
    const stop = store.subscribeRow("BASKETBALL", "alice", heard.alice);
    store.subscribeRow("BASKETBALL", "bob", heard.bob);
    store.subscribeCategory("BASKETBALL", heard.basketball);
    store.subscribeCategory("TENNIS", heard.tennis);
    const calls = () => Object.values(heard).map((listener) => listener.mock.calls.length);
    return { store, stop, calls };
  }

  it("is only the row that changed, and its category once", () => {
    const { store, calls } = watched();

    store.save(row("alice", { version: 1 }), row("bob"));

    expect(calls()).toEqual([1, 0, 1, 0]);
  });

  it("is nobody when nothing changed", () => {
    const { store, calls } = watched();
    const before = store.getRow("BASKETBALL", "alice");

    store.applySnapshot(snapshot([row("alice"), row("bob")], { revision: 2 }));

    expect(calls()).toEqual([0, 0, 0, 0]);
    expect(store.getRow("BASKETBALL", "alice")).toBe(before);
  });

  it("is the row of a removed player", () => {
    const { store, calls } = watched();

    store.applySnapshot(snapshot(undefined, { revision: 2, roster: ["bob"] }));

    expect(calls()).toEqual([1, 0, 1, 0]);
  });

  it("is no longer someone who stopped listening", () => {
    const { store, stop, calls } = watched();
    stop();

    store.save(row("alice", { version: 1 }));

    expect(calls()).toEqual([0, 0, 1, 0]);
  });
});
