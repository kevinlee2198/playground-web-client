import { render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/i18n/navigation", () => ({
  Link: ({
    children,
    href,
    ...props
  }: {
    children: ReactNode;
    href: string;
    [key: string]: unknown;
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock("next-intl", async (original) => {
  const actual = await original<typeof import("next-intl")>();
  const { getMessageFallback } = await import("@/i18n/message-fallback");
  const { default: messages } = await import("../../../messages/en.json");
  const t = actual.createTranslator({ locale: "en", messages, getMessageFallback });
  return {
    ...actual,
    useTranslations: () => t,
    useFormatter: () => actual.createFormatter({ locale: "en", timeZone: "UTC" }),
  };
});

vi.mock("@/features/game-page/game-hero-content", () => ({
  GameHeroContent: ({ game }: { game: { gameStatus: string } }) => (
    <div data-testid="game-hero-content" data-status={game.gameStatus} />
  ),
}));

vi.mock("@/features/game/sport-badge", () => ({
  SportBadge: ({ sportType }: { sportType: string }) => (
    <span data-testid="sport-badge" data-sport={sportType}>
      {sportType}
    </span>
  ),
}));

import { GameDetailHero } from "@/features/game-page/game-detail-hero";
import { GameStatus, SportType } from "@/graphql/enums.generated";
import { SportFormat } from "@/lib/constants";
import type { GameDetailFragment } from "@/features/game/game-detail.generated";
import { belongsToSeason, mockSingles, mockTeam } from "../../../tests/fixtures/mock-data/games";
import { basketballGameDetail } from "../../helpers/basketball-game-detail";
import { teamSides } from "../../helpers/team-sides";

function renderHero(gameOverrides: Partial<GameDetailFragment> = {}) {
  return render(<GameDetailHero game={basketballGameDetail(gameOverrides)} />);
}

describe("GameDetailHero", () => {
  const [alpha, beta] = teamSides(null, null);
  const gamma = mockTeam({ id: "12", name: "Team Gamma" });

  it.each([
    ["one side", [alpha], ["Team Alpha"]],
    ["three sides", [alpha, beta, gamma], ["Team Alpha", "Team Beta", "Team Gamma"]],
  ])("lists %s of a planned game, not as opponents", (_what, sides, listed) => {
    renderHero({ gameStatus: GameStatus.SCHEDULED, sides });

    const list = within(screen.getByText("Team Alpha").closest("ul")!);
    expect(list.getAllByRole("listitem").map((side) => side.textContent)).toEqual(listed);
    expect(screen.queryByText(/ vs /)).toBeNull();
  });

  it("renders sport badge and format badge centered", () => {
    renderHero();

    expect(screen.getByTestId("sport-badge")).toBeInTheDocument();
    expect(screen.getByText("5v5")).toBeInTheDocument();
  });

  it("shows no format badge for a format it does not know", () => {
    const { container } = renderHero({
      metadata: {
        __typename: "BasketballGameMetadata",
        basketballFormat: "NINE_ON_NINE" as never,
        periods: 4,
      },
    });

    expect(container.querySelectorAll('[data-slot="badge"]')).toHaveLength(0);
  });

  it("renders GameHeroContent for IN_PROGRESS game", () => {
    renderHero({ gameStatus: GameStatus.IN_PROGRESS });

    expect(screen.getByTestId("game-hero-content")).toBeInTheDocument();
    expect(screen.getByTestId("game-hero-content")).toHaveAttribute(
      "data-status",
      "IN_PROGRESS",
    );
  });

  it("renders GameHeroContent for COMPLETE game", () => {
    renderHero({ gameStatus: GameStatus.COMPLETE });

    expect(screen.getByTestId("game-hero-content")).toBeInTheDocument();
    expect(screen.getByTestId("game-hero-content")).toHaveAttribute(
      "data-status",
      "COMPLETE",
    );
  });

  it("renders GameHeroContent for SCHEDULED game", () => {
    renderHero({ gameStatus: GameStatus.SCHEDULED });

    expect(screen.getByTestId("game-hero-content")).toBeInTheDocument();
    expect(screen.getByTestId("game-hero-content")).toHaveAttribute(
      "data-status",
      "SCHEDULED",
    );
  });

  it("shows the real start as soon as an update says that the game has started", () => {
    const planned = basketballGameDetail({ gameStatus: GameStatus.SCHEDULED });
    const { container, rerender } = render(<GameDetailHero game={planned} />);

    rerender(
      <GameDetailHero
        game={{ ...planned, gameStatus: GameStatus.IN_PROGRESS, startedAt: "2026-03-09T23:05:00Z" }}
      />,
    );

    expect(container.querySelector("time")).toHaveTextContent(/^Monday, Mar 9, 2026, 7:05\sPM EDT$/);
  });

  it("draws no places without a name, and keeps the names of teams", () => {
    const hero = (game: Partial<GameDetailFragment>) => (
      <GameDetailHero
        game={basketballGameDetail({ gameStatus: GameStatus.SCHEDULED, ...game })}
        hasNames={false}
      />
    );
    const { rerender } = render(
      hero({ participationType: "INDIVIDUAL", sides: [mockSingles(null), mockSingles(null)] }),
    );
    expect(screen.queryByText(/Athlete/)).toBeNull();

    rerender(hero({}));
    expect(screen.getByText("Team Alpha vs Team Beta")).toBeInTheDocument();
  });

  it("renders matchup headline for SCHEDULED game", () => {
    renderHero({ gameStatus: GameStatus.SCHEDULED });

    expect(screen.getByText("Team Alpha vs Team Beta")).toBeInTheDocument();
  });

  it("does not render matchup headline for live games", () => {
    renderHero({ gameStatus: GameStatus.IN_PROGRESS });

    expect(
      screen.queryByText("Team Alpha vs Team Beta"),
    ).not.toBeInTheDocument();
  });

  describe("the place", () => {
    const address = {
      street: "123 Main St",
      city: "Los Angeles",
      state: "CA",
      postalCode: "90001",
      country: "US",
    };
    const coordinates = { latitude: 34.05, longitude: -118.24 };

    it("shows the name with the court, the address, the way there and the map's credit", () => {
      renderHero({
        place: { name: "Riverside Park", address, coordinates, venue: null },
        court: "Court 3",
      });

      expect(screen.getByText("Riverside Park · Court 3")).toBeInTheDocument();
      expect(screen.getByText("123 Main St, Los Angeles, CA, 90001, US")).toBeInTheDocument();
      expect(screen.getByRole("link", { name: "Directions" })).toHaveAttribute(
        "href",
        "https://www.google.com/maps/dir/?api=1&destination=34.05%2C-118.24",
      );
      expect(screen.getByRole("link", { name: /OpenStreetMap/ })).toBeInTheDocument();
    });

    it("leads to the page of a venue by its name alone", () => {
      renderHero({
        place: { name: "Riverside Park", address, coordinates, venue: { id: "9" } },
        court: "Court 3",
      });

      expect(screen.getByRole("link", { name: "Riverside Park" })).toHaveAttribute(
        "href",
        "/venue/9",
      );
      expect(screen.getByText(/Court 3/)).toHaveTextContent(/^Riverside Park · Court 3$/);
    });

    it("shows the court and the address of a place without a name", () => {
      renderHero({ place: { name: null, address, coordinates, venue: null }, court: "Court 3" });

      expect(screen.getByText("Court 3")).toBeInTheDocument();
      expect(screen.getByText("123 Main St, Los Angeles, CA, 90001, US")).toBeInTheDocument();
    });

    it("shows typed words, without a way there or a credit", () => {
      renderHero({ place: { name: "Mike's garage", address: null, coordinates: null, venue: null } });

      expect(screen.getByText("Mike's garage")).toBeInTheDocument();
      expect(screen.queryByRole("link")).not.toBeInTheDocument();
    });

    it("shows only the city when nothing else is known", () => {
      renderHero({
        place: {
          name: null,
          address: { street: null, city: "Los Angeles", state: "CA", postalCode: null, country: "US" },
          coordinates: null,
          venue: null,
        },
      });

      expect(screen.getByText("Los Angeles, CA, US")).toBeInTheDocument();
      expect(screen.queryByRole("link")).not.toBeInTheDocument();
    });

    it("shows nothing without a place", () => {
      const { container } = renderHero();

      expect(container.querySelector(".lucide-map-pin")).not.toBeInTheDocument();
    });
  });

  it("names the division of a league's two teams after the league and the season", () => {
    const leagueTeam = { division: { id: "1", name: "Division 1" } };
    renderHero({
      ...belongsToSeason,
      sides: teamSides(null, null).map((side) => ({ ...side, leagueTeam })),
    });

    expect(
      screen.getByRole("link", { name: "City League · Fall 2026 · Division 1" }),
    ).toBeInTheDocument();
  });

  it("applies sport wash background for basketball", () => {
    const { container } = renderHero({
      sportType: SportType.BASKETBALL,
      gameStatus: GameStatus.COMPLETE,
    });

    const section = container.querySelector("section");
    expect(section?.className).toContain("from-sport-basketball");
  });

  it("applies sport-themed gradient background for tennis", () => {
    const { container } = renderHero({
      sportType: SportType.TENNIS,
      gameStatus: GameStatus.COMPLETE,
      metadata: {
        __typename: "TennisGameMetadata",
        tennisFormat: SportFormat.SINGLES,
        tennisBestOf: 3,
        tiebreakFinalSet: false,
      },
    });

    const section = container.querySelector("section");
    expect(section?.className).toContain("from-sport-tennis");
  });

  it("applies sport-themed gradient background for football", () => {
    const { container } = renderHero({
      sportType: SportType.FOOTBALL,
      gameStatus: GameStatus.COMPLETE,
      metadata: {
        __typename: "FootballGameMetadata",
        footballFormat: SportFormat.FLAG_FOOTBALL,
        periods: 4,
      },
    });

    const section = container.querySelector("section");
    expect(section?.className).toContain("from-sport-football");
  });

  it("says the rules between the score and the date", () => {
    renderHero({ gameStatus: GameStatus.COMPLETE });

    const rules = screen.getByRole("list", { name: "Game Rules" });
    expect(screen.getByTestId("game-hero-content").nextElementSibling).toBe(rules);
    expect(rules.nextElementSibling).toContainElement(document.querySelector("time"));
  });
});
