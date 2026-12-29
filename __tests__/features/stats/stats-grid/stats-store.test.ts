import { createStatsStore } from "@/features/stats/stats-grid/stats-store";
import type { StatsFragment } from "@/features/stats/categories";
import { describe, expect, it, vi } from "vitest";
import { mockBasketballStatsRow } from "../../../../tests/fixtures/mock-data/game-stats";

type Row = StatsFragment<"BASKETBALL">;

function row(userId: string, values: Partial<Row> = {}): Row {
  return { ...mockBasketballStatsRow(values), user: { __typename: "User", id: userId } };
}

function storeWith(rows: Row[] | null) {
  const store = createStatsStore({ BASKETBALL: rows });
  const heard = { alice: vi.fn(), bob: vi.fn(), basketball: vi.fn(), tennis: vi.fn() };
  const stopAlice = store.subscribeRow("BASKETBALL", "alice", heard.alice);
  store.subscribeRow("BASKETBALL", "bob", heard.bob);
  store.subscribeCategory("BASKETBALL", heard.basketball);
  store.subscribeCategory("TENNIS", heard.tennis);
  return {
    ...store,
    stopAlice,
    pointsOf: (userId: string) => store.getRow("BASKETBALL", userId)?.server?.points,
    userIds: () => store.getServerRows("BASKETBALL").map(({ user }) => user.id),
    calls: () => Object.values(heard).map((listener) => listener.mock.calls.length),
  };
}

describe("swap", () => {
  it("replaces a category that came, and leaves one that is null", () => {
    const store = storeWith([row("alice", { points: 10 }), row("bob")]);

    store.swap({ BASKETBALL: null, TENNIS: [] });
    expect(store.userIds()).toEqual(["alice", "bob"]);

    store.swap({ BASKETBALL: [row("alice", { version: 1, points: 20 }), row("carol")] });
    expect(store.userIds()).toEqual(["alice", "carol"]);
    expect(store.pointsOf("alice")).toBe(20);
  });

  it("goes on telling the other listeners of a row when one stops", () => {
    const { subscribeRow, swap, stopAlice, calls } = storeWith([row("alice", { points: 10 })]);
    const other = vi.fn();
    subscribeRow("BASKETBALL", "alice", other);

    stopAlice();
    swap({ BASKETBALL: [row("alice", { version: 1, points: 12 })] });

    expect(calls()).toEqual([0, 0, 1, 0]);
    expect(other).toHaveBeenCalledOnce();
  });

  it("drops a player missing from the new rows, and tells only their listeners and the category", () => {
    const store = storeWith([row("alice"), row("bob")]);

    store.swap({ BASKETBALL: [row("bob")] });

    expect(store.getRow("BASKETBALL", "alice")).toBeUndefined();
    expect(store.calls()).toEqual([1, 0, 1, 0]);
  });

  it("keeps the object of an unchanged row, and tells nobody", () => {
    const store = storeWith([row("alice"), row("bob")]);
    const before = store.getRow("BASKETBALL", "alice");

    store.swap({ BASKETBALL: [row("bob"), row("alice")] });

    expect(store.getRow("BASKETBALL", "alice")).toBe(before);
    expect(store.calls()).toEqual([0, 0, 0, 0]);
  });

  it("tells the listeners of the row that changed, and the category once", () => {
    const store = storeWith([row("alice"), row("bob")]);

    store.swap({ BASKETBALL: [row("alice", { version: 1 }), row("bob")] });

    expect(store.calls()).toEqual([1, 0, 1, 0]);
  });

  it("no longer tells someone who stopped listening", () => {
    const store = storeWith([row("alice")]);
    store.stopAlice();

    store.swap({ BASKETBALL: [row("alice", { version: 1 })] });

    expect(store.calls()).toEqual([0, 0, 1, 0]);
  });

  it.each([
    ["the higher version of the same row", { id: "5", version: 3 }, 20],
    ["the held row over a lower version of it", { id: "5", version: 1 }, 10],
    ["a row with another id, also with a lower version", { id: "4", version: 0 }, 20],
  ])("shows %s", (_what, key, expected) => {
    const store = storeWith([row("alice", { id: "5", version: 2, points: 10 })]);

    store.swap({ BASKETBALL: [row("alice", { ...key, points: 20 })] });

    expect(store.pointsOf("alice")).toBe(expected);
  });

  it("leaves out a hidden person's row", () => {
    const hidden: Row = { ...mockBasketballStatsRow(), user: { __typename: "HiddenUser" } };
    const store = storeWith([hidden, row("alice")]);
    expect(store.userIds()).toEqual(["alice"]);

    store.swap({ BASKETBALL: [row("bob"), hidden] });
    expect(store.userIds()).toEqual(["bob"]);
  });
});

describe("saved", () => {
  it("puts the rows in and keeps the other players'", () => {
    const store = storeWith([row("alice", { points: 10 }), row("bob", { points: 4 })]);

    store.saved("BASKETBALL", [row("alice", { version: 1, points: 20 }), row("carol")]);

    expect(store.userIds()).toEqual(["alice", "bob", "carol"]);
    expect(store.pointsOf("alice")).toBe(20);
    expect(store.pointsOf("bob")).toBe(4);
  });

  it("keeps a row of the same id with a higher version", () => {
    const store = storeWith([row("alice", { version: 2, points: 10 })]);

    store.saved("BASKETBALL", [row("alice", { version: 1, points: 20 })]);

    expect(store.pointsOf("alice")).toBe(10);
    expect(store.calls()).toEqual([0, 0, 0, 0]);
  });

  it("tells only the listeners of the rows that changed", () => {
    const store = storeWith([row("alice"), row("bob")]);

    store.saved("BASKETBALL", [row("alice", { version: 1 })]);

    expect(store.calls()).toEqual([1, 0, 1, 0]);
  });
});

describe("fill", () => {
  it("keeps the row held when a later read brings another row of the same player", () => {
    const store = createStatsStore({ BASKETBALL: [row("alice", { id: "2", points: 10 })] });

    store.fill({ BASKETBALL: [row("alice", { id: "1", version: 9, points: 4 })] });

    expect(store.getRow("BASKETBALL", "alice")?.server?.points).toBe(10);
  });
});

describe("a category that could not be read", () => {
  it("has failed until its first rows come, an empty list included", () => {
    const store = storeWith(null);
    expect(store.isReadFailed("BASKETBALL")).toBe(true);

    store.swap({ BASKETBALL: null });
    expect(store.isReadFailed("BASKETBALL")).toBe(true);
    expect(store.calls()).toEqual([0, 0, 0, 0]);

    store.swap({ BASKETBALL: [] });
    expect(store.isReadFailed("BASKETBALL")).toBe(false);
    expect(store.calls()).toEqual([0, 0, 1, 0]);
  });

  it("is every category when the statistics could not be read at all", () => {
    expect(createStatsStore(null).isReadFailed("TENNIS")).toBe(true);
  });

  it("is filled by a later read, which elsewhere brings newer versions and rows not seen before", () => {
    const store = createStatsStore({
      BASKETBALL: [row("alice", { version: 3, points: 10 }), row("bob", { version: 3, points: 10 })],
      TENNIS: null,
    });

    store.fill({
      BASKETBALL: [
        row("alice", { version: 4, points: 11 }),
        row("bob", { version: 2, points: 9 }),
        row("carol", { version: 1, points: 8 }),
      ],
      TENNIS: [],
    });

    expect(store.getRow("BASKETBALL", "alice")?.server?.points).toBe(11);
    expect(store.getRow("BASKETBALL", "bob")?.server?.points).toBe(10);
    expect(store.getRow("BASKETBALL", "carol")?.server?.points).toBe(8);
    expect(store.isReadFailed("TENNIS")).toBe(false);
  });

  it("does not bring back a row that a live event has removed", () => {
    const store = createStatsStore({ BASKETBALL: [row("alice"), row("bob", { id: "2" })] });
    store.swap({ BASKETBALL: [row("alice")] });

    store.fill({ BASKETBALL: [row("alice"), row("bob", { id: "2", version: 9 })] });

    expect(store.getRow("BASKETBALL", "bob")).toBeUndefined();
  });
});
