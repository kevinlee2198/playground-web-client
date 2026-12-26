import { render, screen } from "@testing-library/react";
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
    useFormatter: () => ({ dateTime: (date: Date) => date.toISOString() }),
  };
});

vi.mock("@/components/game/live/game-hero-content", () => ({
  GameHeroContent: ({
    game,
    formattedDate,
  }: {
    game: { gameStatus: string };
    formattedDate: string;
  }) => (
    <div data-testid="game-hero-content" data-status={game.gameStatus}>
      <span data-testid="formatted-date">{formattedDate}</span>
    </div>
  ),
}));

vi.mock("@/components/game/sport-badge", () => ({
  SportBadge: ({ sportType }: { sportType: string }) => (
    <span data-testid="sport-badge" data-sport={sportType}>
      {sportType}
    </span>
  ),
}));

import { GameDetailHero } from "@/components/game/game-detail-hero";
import { GameStatus, type GameVisibility, SportType } from "@/graphql/enums.generated";
import { SportFormat } from "@/lib/constants";
import type { GameDetailFragment } from "@/components/game/live/game-detail-client.generated";
import { basketballGameDetail } from "../../helpers/basketball-game-detail";

function renderHero(gameOverrides: Partial<GameDetailFragment> = {}) {
  return render(<GameDetailHero game={basketballGameDetail(gameOverrides)} />);
}

describe("GameDetailHero", () => {
  it("renders sport badge and format badge centered", () => {
    renderHero();

    expect(screen.getByTestId("sport-badge")).toBeInTheDocument();
    expect(screen.getByText("5v5")).toBeInTheDocument();
  });

  it("shows no format badge for a format it does not know", () => {
    const { container } = renderHero({
      metadata: {
        __typename: "BasketballGameMetadata",
        basketballFormat: "SEVEN_ON_SEVEN" as never,
        periods: 4,
      },
    });

    expect(container.querySelectorAll('[data-slot="badge"]')).toHaveLength(0);
  });

  it("shows only the lock for a visibility it does not know", () => {
    const { container } = renderHero({ visibility: "SECRET" as GameVisibility });

    expect(container.querySelector(".lucide-lock")).toBeInTheDocument();
    expect(screen.queryByText(/SECRET/)).not.toBeInTheDocument();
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

  it("renders venue and date metadata", () => {
    renderHero({
      location: {
        id: "1",
        name: null,
        address: { street: null, city: "Los Angeles", state: "CA", postalCode: null, country: "US" },
        coordinates: null,
      },
    });

    expect(screen.getByText("Los Angeles, CA, US")).toBeInTheDocument();
  });

  it("does not render location without a location", () => {
    renderHero();

    expect(screen.queryByTestId("map-pin")).not.toBeInTheDocument();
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

    const rules = screen.getByRole("list", { name: "Game rules" });
    expect(screen.getByTestId("game-hero-content").nextElementSibling).toBe(rules);
    expect(rules.nextElementSibling).toContainElement(document.querySelector("time"));
  });

  it("renders formatted date in metadata row", () => {
    renderHero({ startDate: "2026-03-10T19:00:00.000Z" });

    expect(screen.getAllByText("2026-03-10T19:00:00.000Z").length).toBeGreaterThan(0);
  });
});
