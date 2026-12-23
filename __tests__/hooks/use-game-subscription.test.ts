import { act, renderHook } from "@testing-library/react";
import { parse, print, visit } from "graphql";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LiveState } from "@/lib/graphql/subscribe-live";
import { mockBasketballStatsRow } from "../../tests/fixtures/mock-data/game-stats";

const { subscribeLive, unsubscribe, fetchMock, client } = vi.hoisted(() => ({
  subscribeLive: vi.fn(),
  unsubscribe: vi.fn(),
  fetchMock: vi.fn(),
  client: {},
}));

vi.mock("@/components/auth/actions", () => ({ getAccessToken: vi.fn() }));
vi.mock("@/lib/graphql/ws-client", () => ({ getGraphQLWsClient: () => client }));
vi.mock("@/lib/graphql/subscribe-live", () => ({ subscribeLive }));

import { GameEventsDocument } from "@/hooks/game-events.generated";
import { useGameSubscription } from "@/hooks/use-game-subscription";

const SNAPSHOT_EVENTS = [
  "GameStartedEvent",
  "GameEndedEvent",
  "GameResultsFinalizedEvent",
  "GameResultsUnfinalizedEvent",
  "GameResultChangedEvent",
  "GameCancelledEvent",
  "GameScoreUpdatedEvent",
  "GameParticipantAddedEvent",
  "GameParticipantRemovedEvent",
  "TeamRosterUpdatedEvent",
  "GameUpdatedEvent",
];

const STARTED = { __typename: "GameSubscriptionStartedEvent" };
const CAUGHT_UP = { game: { id: "42" }, stats: {} };

function snapshot(revision: number, __typename = "GameScoreUpdatedEvent") {
  return { __typename, game: { revision } };
}

function saved(...rows: unknown[]) {
  return { __typename: "BasketballStatsSavedEvent", basketballStats: rows };
}

function watchGame() {
  const handlers = { onGame: vi.fn<(game: { revision: number }) => boolean>(() => true), onBasketballStats: vi.fn(), onCatchUp: vi.fn(() => true) };
  const view = renderHook(({ gameId }) => useGameSubscription(gameId, handlers), {
    initialProps: { gameId: "42" },
  });
  const sink = () => subscribeLive.mock.lastCall![3];
  return {
    ...view,
    ...handlers,
    receive: (gameEvents: unknown) => act(() => sink().next({ data: { gameEvents } })),
    receiveResult: (result: unknown) => act(() => sink().next(result)),
    report: (state: LiveState) => act(() => sink().onState(state)),
    state: () => view.result.current.state,
    games: () => handlers.onGame.mock.calls.map(([game]) => game),
    revisions: () => handlers.onGame.mock.calls.map(([game]) => game.revision),
  };
}

async function pass(ms: number) {
  await act(() => vi.advanceTimersByTimeAsync(ms));
}

function setHidden(isHidden: boolean) {
  vi.spyOn(document, "hidden", "get").mockReturnValue(isHidden);
  act(() => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockImplementation(async () => Response.json(CAUGHT_UP));
  subscribeLive.mockReturnValue(unsubscribe);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

describe("the subscription", () => {
  it("is to the game's events, and follows the game", () => {
    const { rerender, unmount } = watchGame();
    expect(subscribeLive).toHaveBeenCalledExactlyOnceWith(
      client,
      GameEventsDocument,
      { gameId: "42" },
      expect.anything(),
    );

    rerender({ gameId: "43" });
    expect(unsubscribe).toHaveBeenCalledTimes(1);
    expect(subscribeLive.mock.lastCall![2]).toEqual({ gameId: "43" });

    unmount();
    expect(unsubscribe).toHaveBeenCalledTimes(2);
  });

  it("gives its state to the page", () => {
    const { state, report } = watchGame();
    expect(state()).toEqual({ status: "connecting" });

    report({ status: "retrying" });

    expect(state()).toEqual({ status: "retrying" });
  });

  it("asks an event only for what the page reads, and an update for the page's whole game", () => {
    const fields: Record<string, string> = {};
    visit(parse(GameEventsDocument), {
      FragmentDefinition: () => false,
      InlineFragment: ({ typeCondition, selectionSet }) => {
        fields[typeCondition!.name.value] = selectionSet.selections
          .map(print)
          .join()
          .replace(/\s+/g, " ");
      },
    });

    expect(fields).toEqual({
      ...Object.fromEntries(SNAPSHOT_EVENTS.map((name) => [name, "game { ...GameLive }"])),
      GameUpdatedEvent: "game { ...GameDetail }",
      BasketballStatsSavedEvent: "basketballStats { ...BasketballStatsRow }",
    });
  });
});

describe("the game an event brings", () => {
  it.each(SNAPSHOT_EVENTS)("is taken from %s after 300 ms", async (typename) => {
    const { receive, revisions } = watchGame();

    receive(snapshot(1, typename));
    await pass(299);
    expect(revisions()).toEqual([]);
    await pass(1);

    expect(revisions()).toEqual([1]);
  });

  it("is the newest of those that came within 300 ms, whatever their order", async () => {
    const { receive, revisions } = watchGame();

    receive(snapshot(1));
    receive(snapshot(3));
    receive(snapshot(2));
    await pass(300);

    expect(revisions()).toEqual([3]);
  });

  it("brings what only an update has as well, although a newer event came right after it", async () => {
    const { receive, games } = watchGame();
    const updated = { revision: 6, description: "New place" };

    receive({ __typename: "GameUpdatedEvent", game: { revision: 5, description: "Old place" } });
    receive({ __typename: "GameUpdatedEvent", game: updated });
    receive(snapshot(7));
    await pass(300);

    expect(games()).toEqual([updated, { revision: 7 }]);
  });

  it("is made up for when an update came too late to be applied, and is let go otherwise", async () => {
    const { receive, onGame } = watchGame();
    onGame.mockReturnValue(false);

    receive(snapshot(1));
    await pass(5000);
    expect(fetchMock).not.toHaveBeenCalled();

    receive(snapshot(1, "GameUpdatedEvent"));
    await pass(300);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("is not held back for ever by events that keep coming", async () => {
    const { receive, revisions } = watchGame();

    for (let revision = 1; revision <= 6; revision++) {
      receive(snapshot(revision));
      await pass(100);
    }

    expect(revisions()).toEqual([3, 6]);
  });

  it("waits while the tab is hidden, and comes when it is shown again", async () => {
    const { receive, revisions } = watchGame();
    setHidden(true);
    receive(snapshot(1));
    receive(snapshot(2));
    await pass(1000);
    expect(revisions()).toEqual([]);

    setHidden(false);

    expect(revisions()).toEqual([2]);
    await pass(1000);
    expect(revisions()).toEqual([2]);
  });

  it("does not come after the page was left", async () => {
    const { receive, unmount, onGame } = watchGame();
    receive(snapshot(1));

    unmount();
    await pass(300);

    expect(onGame).not.toHaveBeenCalled();
  });
});

describe("saved stats", () => {
  const alice = mockBasketballStatsRow({ id: "1", points: 2 });
  const later = mockBasketballStatsRow({ id: "1", version: 1, points: 4 });

  it("all arrive at once, between game events and in a hidden tab", () => {
    const { receive, onBasketballStats } = watchGame();
    setHidden(true);

    receive(saved(alice));
    receive(snapshot(1));
    receive(saved(later));

    expect(onBasketballStats.mock.calls).toEqual([[[alice]], [[later]]]);
  });

  it("leave out hidden players and rows that are missing", () => {
    const { receive, onBasketballStats } = watchGame();

    receive(saved({ ...alice, user: { __typename: "HiddenUser" } }, null, later));

    expect(onBasketballStats).toHaveBeenCalledWith([later]);
  });
});

describe("a catch-up", () => {
  it("follows every started event, the first one at once", async () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const { receive, onCatchUp } = watchGame();

    receive(STARTED);
    await pass(0);
    expect(fetchMock).toHaveBeenCalledExactlyOnceWith("/api/games/42/live", expect.anything());
    expect(onCatchUp).toHaveBeenCalledWith(CAUGHT_UP);

    receive(STARTED);
    await pass(999);
    expect(onCatchUp).toHaveBeenCalledTimes(1);
    await pass(1);
    expect(onCatchUp).toHaveBeenCalledTimes(2);
  });

  const errors = [{ message: "INTERNAL_ERROR" }];

  it.each([
    ["no data", { data: null, errors }],
    ["no event", { data: { gameEvents: null }, errors }],
    ["no game", { data: { gameEvents: { __typename: "GameStartedEvent", game: null } }, errors }],
    [
      "no updated game",
      { data: { gameEvents: { __typename: "GameUpdatedEvent", game: null } }, errors },
    ],
    ["no stats", { data: { gameEvents: { ...saved(), basketballStats: null } }, errors }],
    ["a type this page does not know", { data: { gameEvents: { __typename: "NewEvent" } } }],
  ])("makes up for an event with %s", async (_what, result) => {
    const { receiveResult, onCatchUp, onGame } = watchGame();

    receiveResult(result);
    await pass(300);

    expect(onCatchUp).toHaveBeenCalledTimes(1);
    expect(onGame).not.toHaveBeenCalled();
  });

  it("does not follow an ordinary event", async () => {
    const { receive } = watchGame();

    receive(snapshot(1));
    receive(snapshot(2, "GameUpdatedEvent"));
    receive(saved());
    await pass(5000);

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("comes when the page asks for one, and not after the page was left", async () => {
    const { result, unmount, onCatchUp } = watchGame();

    act(() => result.current.requestCatchUp());
    await pass(0);
    expect(onCatchUp).toHaveBeenCalledWith(CAUGHT_UP);

    unmount();
    result.current.requestCatchUp();
    await pass(5000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("is repeated when the page did not apply it, and the page stays live meanwhile", async () => {
    const { receive, report, state, onCatchUp } = watchGame();
    onCatchUp.mockReturnValueOnce(false);
    report({ status: "live" });

    receive(STARTED);
    await pass(0);
    expect(state()).toEqual({ status: "live" });
    await pass(2000);

    expect(onCatchUp).toHaveBeenCalledTimes(2);
  });

  describe("that failed", () => {
    beforeEach(() => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      fetchMock.mockImplementationOnce(async () => new Response(null, { status: 502 }));
    });

    it("makes the page not live until one is applied", async () => {
      const { receive, report, state } = watchGame();
      report({ status: "live" });

      receive(STARTED);
      await pass(0);
      expect(state()).toEqual({ status: "retrying" });
      await pass(1500);

      expect(state()).toEqual({ status: "live" });
    });

    it("is repeated within two seconds of the next start, however long its wait was", async () => {
      vi.spyOn(Math, "random").mockReturnValue(0.5);
      fetchMock.mockImplementation(async () => new Response(null, { status: 502 }));
      const { receive, onCatchUp } = watchGame();
      receive(STARTED);
      await pass(40_000);
      fetchMock.mockImplementation(async () => Response.json(CAUGHT_UP));

      receive(STARTED);
      await pass(2000);

      expect(onCatchUp).toHaveBeenCalledTimes(1);
    });

    it("does not hide that the subscription has stopped", async () => {
      const { receive, report, state } = watchGame();
      receive(STARTED);
      await pass(0);

      report({ status: "stopped", reason: "signIn" });

      expect(state()).toEqual({ status: "stopped", reason: "signIn" });
    });

    it("says nothing of another game", async () => {
      const { receive, state, rerender } = watchGame();
      receive(STARTED);
      await pass(0);

      rerender({ gameId: "43" });

      expect(state()).toEqual({ status: "connecting" });
    });
  });

  it("that finds no game stops the live updates, and keeps what the page shows", async () => {
    fetchMock.mockImplementationOnce(async () => new Response(null, { status: 404 }));
    const { receive, report, state, onGame } = watchGame();
    report({ status: "live" });
    receive(STARTED);
    receive(snapshot(1));

    await pass(5000);

    expect(state()).toEqual({ status: "stopped", reason: "other" });
    expect(unsubscribe).toHaveBeenCalled();
    expect(onGame).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("that finds the session refused offers sign-in, leaves the subscription and keeps the game", async () => {
    fetchMock.mockImplementationOnce(async () => new Response(null, { status: 401 }));
    const { receive, report, state, onGame } = watchGame();
    report({ status: "live" });
    receive(STARTED);
    receive(snapshot(1));

    await pass(5 * 60_000);

    expect(state()).toEqual({ status: "stopped", reason: "signIn" });
    expect(unsubscribe).toHaveBeenCalled();
    expect(onGame).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
