import { act, fireEvent, render, screen } from "@testing-library/react";
import type { ComponentProps } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
  useNow: () => new Date(),
}));

const { useGameEvents } = vi.hoisted(() => ({ useGameEvents: vi.fn() }));
vi.mock("@/features/game-page/use-game-events", () => ({ useGameEvents }));
const { signInWithKeycloak } = vi.hoisted(() => ({ signInWithKeycloak: vi.fn() }));
vi.mock("@/lib/auth-client", () => ({ signInWithKeycloak }));

const { addToast, saveStats } = vi.hoisted(() => ({ addToast: vi.fn(), saveStats: vi.fn() }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: addToast } }));
vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "subject" }));
vi.mock("@/features/stats/stats-grid/save-stats", () => ({ saveStats }));

vi.mock("@/features/stats/game-stats", async () => {
  const { useFailedCategories, useStatsRow } = await import(
    "@/features/stats/stats-grid/use-stats-store"
  );
  const { useRowEntering, useStatEntry } = await import(
    "@/features/stats/stats-grid/use-stat-entry"
  );
  const { cellState } = await import("@/features/stats/stats-grid/entering");
  const categories = ["TENNIS"] as const;
  return {
    GameStats: ({ game }: { game: GameDetailFragment }) => {
      const failed = useFailedCategories(categories);
      const aces = useStatsRow("TENNIS", "athlete-7")?.server?.aces;
      const { enter } = useStatEntry();
      const entering = useRowEntering("TENNIS", "athlete-7");
      return (
        <>
          <p>
            {`${game.gameStatus} at ${game.place?.name}, failed: ${failed}, Alice's aces: ${aces}`}
          </p>
          <p>{`entry: ${cellState(entering, "athlete-7", "aces", undefined)}`}</p>
          <button onClick={() => enter("TENNIS", "athlete-7", "aces", 4)}>Enter aces</button>
          <button onClick={() => enter("TENNIS", "athlete-7", "winners", 2)}>Enter winners</button>
          <button onClick={() => enter("PICKLEBALL", "athlete-7", "dinks", 2)}>Enter dinks</button>
        </>
      );
    },
  };
});
vi.mock("@/features/game-page/game-detail-actions", () => ({
  GameDetailActions: () => null,
}));
vi.mock("@/features/game-page/game-detail-hero", () => ({
  GameDetailHero: ({
    game: { sportType, metadata },
    hasNames,
  }: ComponentProps<typeof GameDetailHero>) => (
    <>
      {!hasNames && <p>hero without names</p>}
      <GameRulesLine sportType={sportType} metadata={metadata} />
    </>
  ),
}));
vi.mock("@/features/game-page/media/game-media-section", () => ({
  GameMediaSection: ({
    canContribute,
    canModerateMedia,
  }: {
    canContribute: boolean;
    canModerateMedia: boolean;
  }) => <p>{`add media: ${canContribute}, moderate media: ${canModerateMedia}`}</p>,
}));
vi.mock("@/features/game-page/answer-panel", () => ({ AnswerPanel: () => null }));
vi.mock("@/features/game-page/game-participants", () => ({
  GameParticipants: ({ currentUserId }: { currentUserId: string | null }) => (
    <p>{`people, read by: ${currentUserId}`}</p>
  ),
}));

import { GameRulesLine } from "@/features/game/game-rules-line";
import { GameDetailClient } from "@/features/game-page/game-detail-client";
import type { GameDetailHero } from "@/features/game-page/game-detail-hero";
import type { GameStatsSnapshot } from "@/features/stats/categories";
import type { GameDetailFragment } from "@/features/game/game-detail.generated";
import {
  mockGameStats,
  mockTennisStatsRow,
} from "../../../tests/fixtures/mock-data/game-stats";
import {
  athleteIdOf,
  mockAthletes,
  mockSingles,
  mockTeam,
  mockUserRef,
  nameless,
  nothingAllowed,
  type MockPerson,
} from "../../../tests/fixtures/mock-data/games";

const alice = mockUserRef("7", "Alice");

function singlesGame(second: MockPerson | null): GameDetailFragment {
  return {
    id: "1",
    place: { name: "Harbor Courts", address: null, coordinates: null },
    court: null,
    revision: 5,
    sportType: "TENNIS",
    metadata: {
      __typename: "TennisGameMetadata",
      tennisFormat: "SINGLES",
      tennisBestOf: 3,
      tiebreakFinalSet: true,
    },
    gameStatus: "COMPLETE",
    kind: null,
    result: null,
    visibility: "PUBLIC",
    viewerAthlete: null,
    ...nothingAllowed,
    participationType: "INDIVIDUAL",
    sides: [
      mockSingles(mockUserRef("8", "Bea"), { id: "1" }),
      mockSingles(second, { id: "2" }),
    ],
  } as unknown as GameDetailFragment;
}

function client(
  game: GameDetailFragment,
  stats: GameStatsSnapshot | null = {},
  currentUserId: string | null = "7",
) {
  return (
    <GameDetailClient
      game={game}
      initialMedia={[]}
      initialMediaPageInfo={{ hasNextPage: false, endCursor: null }}
      initialStats={stats}
      seesChanges={false}
      currentUserId={currentUserId}
    />
  );
}

type Handlers = Parameters<
  typeof import("@/features/game-page/use-game-events").useGameEvents
>[1];

function live(): Handlers {
  return useGameEvents.mock.lastCall![1];
}

beforeEach(() => {
  useGameEvents.mockReturnValue({ status: "live" });
});

function announcement(container: HTMLElement): string | null {
  return container.querySelector('[aria-live="polite"]')?.textContent ?? null;
}

it.each([null, "7"])("shows the people in the game to a reader whose id is %s", (currentUserId) => {
  render(client(singlesGame(alice), {}, currentUserId));
  expect(screen.getByText(`people, read by: ${currentUserId}`)).toBeInTheDocument();
});

describe("GameDetailClient names of a game for anyone with the link", () => {
  const planned = {
    ...singlesGame(null),
    visibility: "LINK" as const,
    gameStatus: "SCHEDULED" as const,
    recording: null,
  };
  const line = () => screen.queryByText("game.participants.signInToSeeWho");

  it("asks a visitor to sign in, and draws no places without a name", () => {
    render(client(planned, {}, null));

    expect(line()).toBeInTheDocument();
    expect(screen.getByText("hero without names")).toBeInTheDocument();
    expect(screen.queryByText(/^people, read by/)).toBeNull();
    expect(screen.queryByText(/failed:/)).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "auth.signIn" }));
    expect(signInWithKeycloak).toHaveBeenCalledOnce();
  });

  it.each([
    ["somebody signed in", planned, "7"],
    ["a visitor to an added game", { ...planned, recording: { recordedBy: null } }, null],
    ["a visitor to a public game", { ...planned, visibility: "PUBLIC" as const }, null],
  ])("shows the people to %s", (_who, game, currentUserId) => {
    render(client(game as GameDetailFragment, {}, currentUserId));

    expect(line()).toBeNull();
    expect(screen.getByText(/^people, read by/)).toBeInTheDocument();
    expect(screen.queryByText("hero without names")).toBeNull();
  });
});

describe("GameDetailClient live announcements", () => {
  it("announces nobody without a name to a visitor of a game for anyone with the link", () => {
    const both = { ...singlesGame(nameless), visibility: "LINK" as const, recording: null };
    const one = { ...both, sides: both.sides.slice(1) };
    const { container, rerender } = render(client(one, {}, null));

    rerender(client(both, {}, null));

    expect(announcement(container)).toBe("");
  });

  it("announces a removal when a singles side loses its athlete", () => {
    const { container, rerender } = render(client(singlesGame(alice)));

    rerender(client(singlesGame(null)));

    expect(announcement(container)).toBe("game.live.participantRemoved");
  });

  it("announces somebody who is added to an empty singles place", () => {
    const { container, rerender } = render(client(singlesGame(null)));

    rerender(client(singlesGame(alice)));

    expect(announcement(container)).toBe("game.live.participantAdded");
  });

  describe("in a team game", () => {
    const teams = (reds: MockPerson[], blues: MockPerson[], recording: unknown = {}) =>
      ({
        ...singlesGame(null),
        participationType: "TEAM",
        recording,
        sides: [
          mockTeam({ id: "1", name: "Reds", athletes: mockAthletes(...reds) }),
          mockTeam({ id: "2", name: "Blues", athletes: mockAthletes(...blues) }),
        ],
      }) as unknown as GameDetailFragment;
    const bea = mockUserRef("8", "Bea");

    it.each([
      ["somebody added afterwards", teams([bea], []), teams([bea], [alice]), "game.live.participantAdded"],
      ["somebody taken off afterwards", teams([bea], [alice]), teams([bea], []), "game.live.participantRemoved"],
      ["nobody who only changed teams", teams([bea, alice], []), teams([bea], [alice]), ""],
      ["nobody in a planned game", teams([bea], [], null), teams([bea], [alice], null), ""],
    ])("announces %s", (_who, before, after, expected) => {
      const { container, rerender } = render(client(before));

      rerender(client(after));

      expect(announcement(container)).toBe(expected);
    });
  });

  it("announces nothing when an athlete's name is hidden", () => {
    const { container, rerender } = render(client(singlesGame(alice)));

    const hidden = singlesGame(nameless);
    hidden.sides[1].athletes[0].id = athleteIdOf(alice);
    rerender(client(hidden));

    expect(announcement(container)).toBe("");
  });

  it("announces a side that joined and one that left", () => {
    const both = singlesGame(alice);
    const one = { ...both, sides: both.sides.slice(1) };
    const { container, rerender } = render(client(one));

    rerender(client(both));
    expect(announcement(container)).toBe("game.live.participantAdded");

    rerender(client(one));
    expect(announcement(container)).toBe("game.live.participantRemoved");
  });

  it("announces a game that is cancelled, and one that is on after all", () => {
    const at = (gameStatus: string) => ({ ...singlesGame(alice), gameStatus }) as GameDetailFragment;
    const { container, rerender } = render(client(at("SCHEDULED")));

    rerender(client(at("CANCELLED")));
    expect(announcement(container)).toBe("game.live.gameCancelled");

    rerender(client(at("SCHEDULED")));
    expect(announcement(container)).toBe("game.actions.resume");
  });

  type StatusAndResult = [gameStatus: string, state: string | null];

  const leagueGame = (...[gameStatus, state]: StatusAndResult) =>
    ({
      ...singlesGame(alice),
      kind: "REGULAR",
      gameStatus,
      result: state && { state },
    }) as GameDetailFragment;

  it.each<[string, StatusAndResult, StatusAndResult, string]>([
    ["is confirmed", ["COMPLETE", "NOT_CONFIRMED"], ["COMPLETE", "FINAL"], "resultsFinalized"],
    ["counts at once", ["IN_PROGRESS", null], ["COMPLETE", "FINAL"], "resultsFinalized"],
    ["is sent and waits", ["IN_PROGRESS", null], ["COMPLETE", "NOT_CONFIRMED"], "gameEnded"],
    ["is reopened", ["COMPLETE", "FINAL"], ["COMPLETE", "NOT_CONFIRMED"], "resultsUnfinalized"],
    [
      "is reopened before anybody started the game",
      ["COMPLETE", "FORFEIT"],
      ["SCHEDULED", null],
      "resultsUnfinalized",
    ],
  ])("announces the result of a league game that %s", (_what, before, after, message) => {
    const { container, rerender } = render(client(leagueGame(...before)));

    rerender(client(leagueGame(...after)));

    expect(announcement(container)).toBe(`game.live.${message}`);
  });

  it("announces that a game of no league ended, not that its result is confirmed", () => {
    const { container, rerender } = render(
      client({ ...leagueGame("IN_PROGRESS", null), kind: null }),
    );

    rerender(client({ ...leagueGame("COMPLETE", "FINAL"), kind: null }));

    expect(announcement(container)).toBe("game.live.gameEnded");
  });

  it("announces nothing when the sides are unchanged", () => {
    const { container, rerender } = render(client(singlesGame(alice)));

    rerender(client(singlesGame(alice)));

    expect(announcement(container)).toBe("");
  });

  it("clears an announcement after five seconds, also when the game changes meanwhile", () => {
    vi.useFakeTimers();
    try {
      const { container } = render(client(singlesGame(alice)));
      act(() => live().onGame(singlesGame(null)));
      expect(announcement(container)).toBe("game.live.participantRemoved");

      act(() => vi.advanceTimersByTime(3_000));
      act(() => live().onGame(singlesGame(null)));
      expect(announcement(container)).toBe("game.live.participantRemoved");

      act(() => vi.advanceTimersByTime(2_000));
      expect(announcement(container)).toBe("");
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("GameDetailClient media", () => {
  it.each([
    [{ canAddMedia: true }, "add media: true, moderate media: false"],
    [{ canModerateMedia: true }, "add media: false, moderate media: true"],
  ])("hands each of its answers to the media section: %o", (answers, shown) => {
    render(client({ ...singlesGame(null), ...answers }));

    expect(screen.getByText(shown)).toBeInTheDocument();
  });
});

describe("GameDetailClient swaps", () => {
  const aces = (count: number, version = 0) => [mockTennisStatsRow({ aces: count, version, athlete: { id: athleteIdOf(alice) } })];
  const at = (revision: number, gameStatus = "COMPLETE") =>
    ({ ...singlesGame(alice), revision, gameStatus }) as GameDetailFragment;
  const shown = () => screen.getByText(/failed/).textContent;

  it("shows the game and the statistics that came live", () => {
    render(client(at(5), { TENNIS: aces(1) }));

    act(() => {
      live().onGame(at(6, "CANCELLED"));
      live().onStats(mockGameStats({ TENNIS: aces(3, 1) }));
    });

    expect(shown()).toBe("CANCELLED at Harbor Courts, failed: , Alice's aces: 3");
  });

  it("ignores a game of a lower revision, from an event and from page data", () => {
    const { rerender } = render(client(at(5)));
    act(() => live().onGame(at(8, "CANCELLED")));

    act(() => live().onGame(at(7)));
    expect(shown()).toMatch(/^CANCELLED/);

    rerender(client(at(6)));
    expect(shown()).toMatch(/^CANCELLED/);
  });

  it("takes a game of the same revision, from an event and from page data", () => {
    const { rerender } = render(client(at(5)));

    act(() => live().onGame(at(5, "CANCELLED")));
    expect(shown()).toMatch(/^CANCELLED/);

    rerender(client(at(5, "IN_PROGRESS")));
    expect(shown()).toMatch(/^IN_PROGRESS/);
  });

  it("keeps nothing of the game before", () => {
    render(client(at(5)));
    const { place: _place, ...withoutPlace } = at(6);

    act(() => live().onGame(withoutPlace as GameDetailFragment));

    expect(shown()).toMatch(/^COMPLETE at undefined/);
  });

  it("shows the rules that came live, and no line once they are all cleared", () => {
    const withRules = (revision: number, tennisBestOf: number | null, tiebreakFinalSet: boolean) =>
      ({
        ...at(revision),
        metadata: {
          __typename: "TennisGameMetadata",
          tennisFormat: "SINGLES",
          tennisBestOf,
          tiebreakFinalSet,
        },
      }) as GameDetailFragment;
    const rules = () => screen.queryAllByRole("listitem").map((rule) => rule.textContent);
    render(client(withRules(5, 3, false)));
    expect(rules()).toEqual(["game.rules.bestOf"]);

    act(() => live().onGame(withRules(6, null, true)));
    expect(rules()).toEqual(["game.rules.tiebreakFinalSet"]);

    act(() => live().onGame(withRules(7, null, false)));
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });

  it("does not replace statistics that came live with page data", () => {
    const { rerender } = render(client(at(5), { TENNIS: aces(1) }));
    act(() => live().onStats(mockGameStats({ TENNIS: [] })));

    rerender(client(at(6), { TENNIS: aces(1) }));

    expect(shown()).toMatch(/Alice's aces: undefined$/);
  });

  it("shows statistics that could not be read once the page has read them again", () => {
    const { rerender } = render(client(at(5), null));
    expect(shown()).toMatch(/failed: TENNIS/);

    rerender(client(at(5), null));
    expect(shown()).toMatch(/failed: TENNIS/);

    rerender(client(at(5), { TENNIS: aces(2) }));
    expect(shown()).toMatch(/failed: , Alice's aces: 2$/);
  });
});

describe("GameDetailClient entries", () => {
  const mayEnter = { ...singlesGame(alice), canEnterStats: true };
  const refused = { kind: "refused", error: { __typename: "RefusedError", reference: "1" } };
  const entry = () => screen.getByText(/^entry/).textContent;
  const enter = (what: "aces" | "winners" | "dinks") =>
    act(async () => fireEvent.click(screen.getByRole("button", { name: `Enter ${what}` })));
  const showGame = (game: GameDetailFragment) => act(async () => live().onGame(game));
  const told = () => addToast.mock.calls.map(([{ title }]) => title);

  beforeEach(() => {
    addToast.mockReset();
    saveStats.mockReset();
  });

  it("saves for the page's person, and shows the stored row", async () => {
    const row = mockTennisStatsRow({ aces: 4, version: 1, athlete: { id: athleteIdOf(alice) } });
    saveStats.mockResolvedValue({ kind: "worked", data: { stats: [row] } });
    render(client(mayEnter, { TENNIS: [] }));

    await enter("aces");

    expect(saveStats).toHaveBeenCalledExactlyOnceWith("TENNIS", "subject", "1", expect.any(String), {
      "athlete-7": { aces: { shown: 4, send: { set: 4 } } },
    });
    expect(screen.getByText(/Alice's aces: 4$/)).toBeInTheDocument();
    expect(entry()).toBe("entry: saved");
    expect(told()).toEqual([]);
  });

  it("says that a save failed when the person has left the page meanwhile", async () => {
    const { promise, resolve } = Promise.withResolvers();
    saveStats.mockReturnValue(promise);
    const { unmount } = render(client(mayEnter));
    await enter("aces");
    unmount();

    await act(async () => resolve({ kind: "failed" }));

    expect(told()).toEqual(["common.outcomes.failed"]);
  });

  it("drops what was entered for someone who left, without a word", async () => {
    saveStats.mockResolvedValue({ kind: "failed" });
    render(client(mayEnter));
    await enter("aces");
    expect(entry()).toBe("entry: notSaved");

    await showGame({ ...mayEnter, ...singlesGame(null), canEnterStats: true });

    expect(entry()).toBe("entry: saved");
    expect(told()).toEqual([]);
  });

  it.each([
    ["on its way", () => new Promise(() => {}), "entry: saving"],
    ["waiting", async () => ({ kind: "failed" }), "entry: notSaved"],
  ])("keeps a number that is %s when the person changes sides", async (_what, answer, state) => {
    saveStats.mockImplementation(answer);
    render(client(mayEnter));
    await enter("aces");

    const [bea, mine] = mayEnter.sides;
    await showGame({
      ...mayEnter,
      sides: [
        { ...bea, athletes: [...bea.athletes, ...mine.athletes] },
        { ...mine, athletes: [] },
      ],
    });

    expect(entry()).toBe(state);
    expect(told()).toEqual([]);
  });

  it.each([
    [
      "the result was confirmed",
      "a league's game is final",
      { kind: "REGULAR", result: { state: "FINAL" } },
      "game.live.resultsFinalizedWhileEditing",
    ],
    [
      "it can't be done",
      "a game of no league was closed",
      { kind: null, result: { state: "FINAL" } },
      "common.outcomes.refused",
    ],
  ])("says that %s when the right to enter ends and %s", async (_what, _when, end, sentence) => {
    saveStats.mockResolvedValue({ kind: "failed" });
    render(client(mayEnter));
    await enter("aces");

    await showGame({ ...mayEnter, canEnterStats: false, ...end } as GameDetailFragment);

    expect(entry()).toBe("entry: saved");
    expect(told()).toEqual([sentence]);
  });

  it("keeps the entries of someone who may still enter their own", async () => {
    saveStats.mockResolvedValue({ kind: "failed" });
    render(client(mayEnter));
    await enter("aces");

    await showGame({ ...mayEnter, canEnterStats: false, canEnterOwnStats: true });

    expect(entry()).toBe("entry: notSaved");
    expect(told()).toEqual([]);
  });

  it("says it once when a save is refused because the right is gone", async () => {
    saveStats.mockResolvedValue(refused);
    const { rerender } = render(client(mayEnter));
    await enter("aces");
    expect(told()).toEqual(["common.outcomes.refused"]);

    await act(async () => rerender(client({ ...mayEnter, canEnterStats: false })));

    expect(entry()).toBe("entry: saved");
    expect(told()).toEqual(["common.outcomes.refused"]);
  });

  it("asks to sign in once for one waiting request", async () => {
    saveStats.mockResolvedValue({ kind: "signIn" });
    render(client(mayEnter));

    await enter("aces");
    await enter("winners");

    expect(saveStats).toHaveBeenCalledTimes(2);
    expect(entry()).toBe("entry: notSaved");
    expect(told()).toEqual(["common.outcomes.signIn"]);
  });

  it("asks to sign in once for each category that waits, also when they take turns", async () => {
    saveStats.mockResolvedValue({ kind: "signIn" });
    render(client(mayEnter));

    await enter("aces");
    await enter("dinks");
    await enter("winners");

    expect(saveStats).toHaveBeenCalledTimes(3);
    expect(told()).toEqual(["common.outcomes.signIn", "common.outcomes.signIn"]);
  });

  it("says nothing when another person is here, because the page loads anew", async () => {
    saveStats.mockResolvedValue({ kind: "differentPerson" });
    render(client(mayEnter));

    await enter("aces");

    expect(entry()).toBe("entry: notSaved");
    expect(told()).toEqual([]);
  });

  const storedLate = {
    kind: "worked",
    data: { stats: [mockTennisStatsRow({ aces: 4, version: 1, athlete: { id: athleteIdOf(alice) } })] },
  };
  it.each([refused, storedLate])('says "not saved" when no answer comes for 40 seconds, and ignores a later one: $kind', async (late) => {
    vi.useFakeTimers();
    try {
      const { promise, resolve } = Promise.withResolvers();
      saveStats.mockReturnValue(promise);
      render(client(mayEnter));
      await enter("aces");

      await act(() => vi.advanceTimersByTimeAsync(39_999));
      expect(entry()).toBe("entry: saving");

      await act(() => vi.advanceTimersByTimeAsync(1));
      expect(entry()).toBe("entry: notSaved");

      await act(async () => resolve(late));
      expect(entry()).toBe("entry: notSaved");
      expect(screen.getByText(/Alice's aces: undefined$/)).toBeInTheDocument();
      expect(told()).toEqual([]);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("GameDetailClient when live updates have stopped", () => {
  it.each([
    [true, "7"],
    [false, null],
  ])("knows whether the viewer is signed in: %s", (isSignedIn, currentUserId) => {
    useGameEvents.mockReturnValue({ status: "stopped", reason: "other" });

    render(client(singlesGame(alice), {}, currentUserId));

    expect(screen.getByRole("button", { name: "common.live.reload" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "auth.signIn" }) === null).toBe(isSignedIn);
  });
});
