import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { LiveState } from "@/lib/graphql/subscribe-live";
import { mockGameStats } from "../../../tests/fixtures/mock-data/game-stats";

const { subscribeLive, unsubscribe, client, refresh } = vi.hoisted(() => ({
  subscribeLive: vi.fn(),
  unsubscribe: vi.fn(),
  client: {},
  refresh: vi.fn(),
}));

vi.mock("@/lib/graphql/ws-client", () => ({ getGraphQLWsClient: () => client }));
vi.mock("@/lib/graphql/subscribe-live", () => ({ subscribeLive }));
vi.mock("@/i18n/navigation", () => ({ useRouter: () => ({ refresh }) }));

import { GameEventsDocument } from "@/features/game-page/game-events.generated";
import { useGameEvents } from "@/features/game-page/use-game-events";

const GAME = { id: "42", revision: 1 };
const STATS = mockGameStats({ TENNIS: [] });

function watchGame() {
  const handlers = { onGame: vi.fn(), onStats: vi.fn() };
  const view = renderHook(({ gameId }) => useGameEvents(gameId, handlers), {
    initialProps: { gameId: "42" },
  });
  const sink = () => subscribeLive.mock.lastCall![3];
  return {
    ...view,
    ...handlers,
    receive: (gameEvents: unknown) => act(() => sink().next({ data: { gameEvents } })),
    report: (state: LiveState) => act(() => sink().onState(state)),
  };
}

beforeEach(() => {
  subscribeLive.mockReturnValue(unsubscribe);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

it("subscribes to the game's events, follows the game, and leaves with the page", () => {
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

it("the start brings the game and its statistics", () => {
  const { receive, onGame, onStats } = watchGame();

  receive({ __typename: "GameSubscriptionStartedEvent", game: { ...GAME, stats: STATS } });

  expect(onGame).toHaveBeenCalledExactlyOnceWith(GAME);
  expect(onStats).toHaveBeenCalledExactlyOnceWith(STATS);
});

it("a start whose statistics could not be read brings the game alone", () => {
  const { receive, onGame, onStats } = watchGame();

  receive({ __typename: "GameSubscriptionStartedEvent", game: { ...GAME, stats: null } });

  expect(onGame).toHaveBeenCalledExactlyOnceWith(GAME);
  expect(onStats).not.toHaveBeenCalled();
});

it("every change arrives at once and by itself, also in a hidden tab", () => {
  vi.spyOn(document, "hidden", "get").mockReturnValue(true);
  const { receive, onGame, onStats } = watchGame();

  receive({ __typename: "GameChangedEvent", game: GAME });
  expect(onGame).toHaveBeenCalledExactlyOnceWith(GAME);
  expect(onStats).not.toHaveBeenCalled();

  receive({ __typename: "GameChangedEvent", game: { ...GAME, revision: 2 } });
  receive({ __typename: "GameStatsChangedEvent", stats: STATS });
  expect(onGame).toHaveBeenCalledTimes(2);
  expect(onStats).toHaveBeenCalledExactlyOnceWith(STATS);
});

it("gives its state to the page", () => {
  const { result, report } = watchGame();
  expect(result.current).toEqual({ status: "connecting" });

  report({ status: "retrying" });

  expect(result.current).toEqual({ status: "retrying" });
});

it.each<[LiveState, number]>([
  [{ status: "stopped", reason: "refused" }, 1],
  [{ status: "stopped", reason: "signIn" }, 0],
  [{ status: "stopped", reason: "other" }, 0],
  [{ status: "retrying" }, 0],
])("%o reads the page again %i times", (state, times) => {
  const { report } = watchGame();

  report(state);

  expect(refresh).toHaveBeenCalledTimes(times);
});
