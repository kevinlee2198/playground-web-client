import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const zone = vi.hoisted(() => ({ current: "UTC" }));

vi.mock("next-intl", async (original) => {
  const actual = await original<typeof import("next-intl")>();
  const { default: messages } = await import("../../../messages/en.json");
  const t = actual.createTranslator({ locale: "en", messages });
  return {
    ...actual,
    useTranslations: () => t,
    useFormatter: () => actual.createFormatter({ locale: "en", timeZone: zone.current }),
  };
});

vi.mock("@/components/game/live/game-detail-client", () => ({
  useGameLiveContext: () => null,
}));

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
import { GameStatus } from "@/graphql/enums.generated";
import type { GameDetailFragment } from "@/components/game/live/game-detail-client.generated";
import { basketballGameDetail } from "../../helpers/basketball-game-detail";

const recording: NonNullable<GameDetailFragment["recording"]> = {
  recordedAt: "2026-11-23T02:00:00Z",
  recordedBy: {
    id: "9",
    username: "dev",
    displayName: "Dev",
    profilePicture: null,
  },
};

const loggedDateOnly: Partial<GameDetailFragment> = {
  recording,
  startDay: "2026-11-22",
  startDate: "2026-11-21T11:00:00Z",
};

function renderHero(overrides: Partial<GameDetailFragment>) {
  const game = basketballGameDetail({ gameStatus: GameStatus.COMPLETE, ...overrides });
  return render(<GameDetailHero game={game} />);
}

function normalized(text: string | null | undefined): string {
  return (text ?? "").replace(/\s+/g, " ").trim();
}

function dateRow(container: HTMLElement): HTMLElement {
  const row = container.querySelector("time")?.closest("p");
  if (!row) throw new Error("date row not found");
  return row;
}

describe("GameDetailHero on a recorded game", () => {
  beforeEach(() => {
    zone.current = "UTC";
  });

  it("shows Played with the calendar day in UTC−11 and UTC+14", async () => {
    zone.current = "Pacific/Pago_Pago";
    const { container, unmount } = await renderHero(loggedDateOnly);

    expect(dateRow(container)).toHaveTextContent("Played Sunday, Nov 22, 2026");
    expect(dateRow(container).textContent).not.toMatch(/\d:\d\d/);
    unmount();

    zone.current = "Pacific/Kiritimati";
    const rerendered = await renderHero(loggedDateOnly);

    expect(dateRow(rerendered.container)).toHaveTextContent(
      "Played Sunday, Nov 22, 2026",
    );
    expect(dateRow(rerendered.container).textContent).not.toMatch(/\d:\d\d/);
  });

  it("wraps only the date in a time element", async () => {
    const { container } = await renderHero(loggedDateOnly);

    const time = container.querySelector('time[datetime="2026-11-22"]');
    expect(normalized(time?.textContent)).toBe("Sunday, Nov 22, 2026");
  });

  it("links Recorded by to the recorder's profile, underlined, with a hidden separator", async () => {
    const { container } = await renderHero(loggedDateOnly);

    const link = screen.getByRole("link", { name: "@dev" });
    expect(link).toHaveAttribute("href", "/user/dev");
    expect(link).toHaveClass("underline");

    const separator = dateRow(container).querySelector('span[aria-hidden="true"]');
    expect(separator).toHaveTextContent("·");
    expect(normalized(separator?.nextSibling?.textContent)).toBe("Recorded by @dev");
    expect(separator?.nextSibling).toContainElement(link);
  });

  it("keeps the calendar icon, Played and its date in one phrase, stacked over Recorded by on phones", async () => {
    const { container } = await renderHero(loggedDateOnly);

    const row = dateRow(container);
    const phrase = container.querySelector('time[datetime="2026-11-22"]')?.parentElement;
    expect(phrase?.parentElement).toBe(row);
    expect(normalized(phrase?.textContent)).toBe("Played Sunday, Nov 22, 2026");
    expect(phrase?.querySelector("svg.lucide-calendar")).toHaveAttribute("aria-hidden", "true");
    expect(row).toHaveClass("flex-col", "sm:flex-row");
    expect(row.querySelector('span[aria-hidden="true"]')).toHaveClass("hidden", "sm:inline");
  });

  it("lets Recorded by wrap anywhere, so a long username stays inside the hero", async () => {
    const { container } = await renderHero(loggedDateOnly);

    const separator = dateRow(container).querySelector('span[aria-hidden="true"]');
    expect(separator?.nextSibling).toHaveClass("max-w-full", "wrap-anywhere");
  });

  it("shows Played without Recorded by when the recorder is gone", async () => {
    const { container } = await renderHero({
      ...loggedDateOnly,
      recording: { ...recording, recordedBy: null },
    });

    const row = dateRow(container);
    expect(row).toHaveTextContent("Played Sunday, Nov 22, 2026");
    expect(row.textContent).not.toContain("Recorded by");
    expect(row.textContent).not.toContain("@");
    expect(row.textContent).not.toContain("·");
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("shows a timed recorded game's time and zone", async () => {
    zone.current = "America/Chicago";
    const { container } = await renderHero({
      ...loggedDateOnly,
      startDay: null,
      startDate: "2026-11-23T00:30:00Z",
    });

    expect(normalized(dateRow(container).textContent)).toContain(
      "Played Sunday, Nov 22, 2026, 6:30 PM CST",
    );
  });

  it("shows a planned game's date without Played, in the hero style", async () => {
    const { container } = await renderHero({
      recording: null,
      startDate: "2026-03-10T19:00:00Z",
    });

    const row = dateRow(container);
    expect(normalized(row.textContent)).toBe(
      "Tuesday, Mar 10, 2026, 7:00 PM UTC",
    );
    expect(normalized(row.querySelector("time")?.textContent)).toBe(
      "Tuesday, Mar 10, 2026, 7:00 PM UTC",
    );
    expect(row.querySelector("time")).toHaveAttribute(
      "datetime",
      "2026-03-10T19:00:00Z",
    );
    expect(row.querySelector("svg.lucide-calendar")).toHaveAttribute(
      "aria-hidden",
      "true",
    );
    expect(row.textContent).not.toContain("Played");
    expect(normalized(screen.getByTestId("formatted-date").textContent)).toBe(
      "Tuesday, Mar 10, 2026, 7:00 PM UTC",
    );
  });
});
