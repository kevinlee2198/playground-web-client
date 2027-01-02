import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { readSeasonGames as ReadSeasonGames } from "@/features/league/reads/read-season-games";
import { GameKind, GameResultState, GameSort, GameStatus } from "@/graphql/enums.generated";
import { mockResult } from "../../../tests/fixtures/mock-data/games";
import {
  mockSeasonGame,
  mockSeasonGames,
  mockSide,
} from "../../../tests/fixtures/mock-data/league";
import { stubIntersectionObserver } from "../../helpers/intersection-observer";
import { renderWithMessages } from "../../helpers/render-with-messages";

const { readSeasonGames } = vi.hoisted(() => ({ readSeasonGames: vi.fn<typeof ReadSeasonGames>() }));

vi.mock("@/features/league/reads/read-season-games", () => ({ readSeasonGames }));
vi.mock("@/i18n/navigation", () => ({
  Link: (props: React.ComponentProps<"a">) => <a {...props} />,
}));

import { SeasonGames } from "@/features/league/season-games";

const notConfirmed = mockResult({ state: GameResultState.NOT_CONFIRMED });
const forfeit = mockResult({ state: GameResultState.FORFEIT, isStated: true });

const NORTH = { id: "n", name: "North" };
const SOUTH = { id: "s", name: "South" };

const COMING = {
  leagueId: "7",
  seasonId: "71",
  sort: GameSort.SCHEDULED_AT_ASC,
  first: 20,
  filter: { startAfter: "2027-01-05T05:00:00Z" },
};

function renderGames(firstPage: Parameters<typeof SeasonGames>[0]["firstPage"]) {
  renderWithMessages(<SeasonGames list={COMING} firstPage={firstPage} />);
}

afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

describe("a game of the season", () => {
  it.each([
    ["planned", { gameStatus: GameStatus.SCHEDULED }, "Reds Blues"],
    ["cancelled", { gameStatus: GameStatus.CANCELLED }, "Cancelled Reds Blues"],
    ["live without a score", { gameStatus: GameStatus.IN_PROGRESS }, "Live Reds Blues"],
    [
      "over without a score",
      { gameStatus: GameStatus.COMPLETE, result: notConfirmed },
      "No score yet Reds Blues",
    ],
    [
      "forfeited by one team",
      { gameStatus: GameStatus.COMPLETE, result: forfeit, winnerSide: { id: "side-Blues" } },
      "Forfeit Reds Blues Blues win.",
    ],
    [
      "forfeited by both teams",
      { gameStatus: GameStatus.COMPLETE, result: forfeit },
      "Forfeit Reds Blues Both teams lose.",
    ],
    [
      "live",
      { gameStatus: GameStatus.IN_PROGRESS, sides: [mockSide("Reds", 1), mockSide("Blues", 0)] },
      "Live Reds 1 Blues 0",
    ],
    [
      "over and not confirmed",
      {
        gameStatus: GameStatus.COMPLETE,
        result: notConfirmed,
        sides: [mockSide("Reds", 3), mockSide("Blues", 1)],
      },
      "Not confirmed yet Reds 3 Blues 1",
    ],
    [
      "a confirmed tie without goals",
      { gameStatus: GameStatus.COMPLETE, sides: [mockSide("Reds", 0), mockSide("Blues", 0)] },
      "Final Reds 0 Blues 0",
    ],
    ["of a team without a name", { sides: [mockSide(null), mockSide("Blues")] }, "Unnamed Team Blues"],
    [
      "of three teams",
      {
        gameStatus: GameStatus.COMPLETE,
        sides: [mockSide("Reds", 3), mockSide("Blues", 1), mockSide("Golds", 0)],
      },
      "Final Reds 3 Blues 1 Golds 0",
    ],
    ["of a play-off", { kind: GameKind.PLAYOFF }, "Reds Blues Play-off"],
    ["that is a friendly", { kind: GameKind.FRIENDLY }, "Reds Blues Friendly"],
    [
      "between two teams of a division",
      { sides: [mockSide("Reds", null, NORTH), mockSide("Blues", null, NORTH)] },
      "Reds Blues North",
    ],
    [
      "of a play-off between two divisions",
      {
        kind: GameKind.PLAYOFF,
        sides: [mockSide("Reds", null, NORTH), mockSide("Blues", null, SOUTH)],
      },
      "Reds Blues North · South · Play-off",
    ],
    [
      "whose teams the viewer may not see",
      { sides: [{ ...mockSide("Reds"), leagueTeam: null }, mockSide("Blues")] },
      "Reds Blues",
    ],
  ])("%s says so", (_what, game, text) => {
    stubIntersectionObserver();
    renderGames(mockSeasonGames([mockSeasonGame({ startDate: "2027-01-06T00:20:00Z", ...game })]));

    const link = screen.getByRole("link");
    expect(link).toHaveAttribute("href", "/game/game-1");
    expect(link).toHaveAccessibleName(`7:20 PM ${text}`);
  });

  it("does not repeat the day of a game that was saved without a time", () => {
    stubIntersectionObserver();
    const sides = [mockSide("Reds", 3), mockSide("Blues", 1)];
    renderGames(
      mockSeasonGames([
        mockSeasonGame({ gameStatus: GameStatus.COMPLETE, startDay: "2027-01-05", sides }),
      ]),
    );

    expect(screen.getByRole("region", { name: "Tuesday, Jan 5, 2027" })).toBeInTheDocument();
    expect(screen.getByRole("link")).toHaveAccessibleName("Final Reds 3 Blues 1");
  });

  it("shows the sets won in a sport with sets", () => {
    stubIntersectionObserver();
    const sides = [3, 1].map((setsWon) => ({
      ...mockSide(`Team ${setsWon}`),
      score: { __typename: "SetsScore" as const, setsWon },
    }));
    renderGames(mockSeasonGames([mockSeasonGame({ gameStatus: GameStatus.COMPLETE, sides })]));

    expect(screen.getByRole("link")).toHaveAccessibleName("7:00 PM Final Team 3 3 Team 1 1");
  });
});

it("continues a day on the next page under the same heading, and asks for that page once", async () => {
  const { intersect, intersectIfObserved } = stubIntersectionObserver();
  readSeasonGames.mockResolvedValue({
    kind: "loaded",
    data: mockSeasonGames([
      mockSeasonGame({ id: "game-2", startDate: "2027-01-06T01:00:00Z" }),
      mockSeasonGame({ id: "game-3", startDate: "2027-01-13T00:00:00Z" }),
    ]),
  });
  renderGames(mockSeasonGames([mockSeasonGame()], "cursor-1"));

  await intersect();
  await waitFor(() => expect(screen.getAllByRole("link")).toHaveLength(3));
  intersectIfObserved();

  const days = screen.getAllByRole("region");
  expect(days.map((day) => within(day).getByRole("heading", { level: 2 }).textContent)).toEqual([
    "Tuesday, Jan 5, 2027",
    "Tuesday, Jan 12, 2027",
  ]);
  expect(days.map((day) => within(day).getAllByRole("link").length)).toEqual([2, 1]);
  expect(readSeasonGames).toHaveBeenCalledExactlyOnceWith({
    ...COMING,
    after: "cursor-1",
  });
});
