import { screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/features/find-games/reads/read-discover-games", () => ({ readDiscoverGames: vi.fn() }));
vi.mock("@/i18n/navigation", () => ({
  Link: (props: React.ComponentProps<"a">) => <a {...props} />,
}));

import { ComingGames } from "@/features/venue/coming-games";
import { comingGamesAt } from "@/features/venue/coming-games-at";
import { mockUserRef } from "../../../tests/fixtures/mock-data/games";
import { basketballGameCard } from "../../helpers/basketball-game-card";
import { renderWithMessages } from "../../helpers/render-with-messages";

afterEach(() => vi.useRealTimers());

describe("the coming games at a venue", () => {
  it("are those that started, or should have, less than a day ago, and those after", () => {
    vi.useFakeTimers({ now: new Date("2027-03-02T18:00:00Z") });

    expect(comingGamesAt("9").input).toEqual({
      venueId: "9",
      gameStatuses: ["SCHEDULED", "IN_PROGRESS"],
      startAfter: "2027-03-01T18:00:00.000Z",
    });
  });

  it("name neither the venue again nor people the viewer follows", () => {
    const game = basketballGameCard({
      place: { name: "Riverside Park", address: { city: "Springfield", state: "IL" } },
      viewerFollowingUsers: { nodes: [mockUserRef("11", "Ada")] },
    });
    renderWithMessages(
      <ComingGames
        firstPage={{
          edges: [{ distance: null, node: game }],
          pageInfo: { hasNextPage: false, endCursor: null },
        }}
        search={comingGamesAt("9")}
      />,
    );

    expect(screen.getByRole("link")).toHaveTextContent("Team Alpha");
    expect(screen.queryByText(/Riverside Park|Springfield/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Ada/)).not.toBeInTheDocument();
  });
});
