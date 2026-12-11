import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const zone = vi.hoisted(() => ({ current: "UTC" }));

vi.mock("next-intl/server", async () => {
  const { createFormatter, createTranslator } = await import("next-intl");
  const { default: messages } = await import("../../../messages/en.json");
  return {
    getTranslations: () =>
      Promise.resolve(createTranslator({ locale: "en", messages })),
    getFormatter: () =>
      Promise.resolve(createFormatter({ locale: "en", timeZone: zone.current })),
  };
});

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
import {
  GameOrigin,
  GameRole,
  GameStatus,
  GameVisibility,
  SportFormat,
  SportType,
  StatEntryMode,
} from "@/lib/constants";
import type { GameDetail, GameRecording } from "@/lib/types/game";
import { gameViewerCan } from "../../helpers/game-viewer-can";
import { plannedGameFields } from "../../helpers/planned-game-fields";

const recording: GameRecording = {
  recordedAt: "2026-11-23T02:00:00Z",
  recordedBy: {
    __typename: "User",
    id: 9,
    username: "dev",
    displayName: "Dev",
    profilePicture: null,
  },
};

const loggedDateOnly: Partial<GameDetail> = {
  origin: GameOrigin.LOGGED,
  recording,
  startDay: "2026-11-22",
  startDate: "2026-11-21T11:00:00Z",
};

function makeGame(overrides: Partial<GameDetail> = {}): GameDetail {
  return {
    id: 1,
    description: null,
    startDate: "2026-03-10T19:00:00Z",
    endDate: "2026-03-10T21:00:00Z",
    sportType: SportType.BASKETBALL,
    metadata: {
      __typename: "BasketballGameMetadata",
      basketballFormat: SportFormat.FIVE_ON_FIVE,
      periods: 4,
    },
    gameStatus: GameStatus.COMPLETE,
    viewerGameRole: GameRole.OWNER,
    viewerCan: gameViewerCan(),
    visibility: GameVisibility.PUBLIC,
    viewerInvitation: null,
    statEntryMode: StatEntryMode.OPEN,
    location: null,
    participants: {
      edges: [
        {
          cursor: "c1",
          node: {
            __typename: "TeamInstance",
            id: 10,
            name: "Team Alpha",
            description: null,
            roster: [],
            guests: [],
            metadata: {
              __typename: "BasketballParticipantMetadata",
              score: 45,
            },
          },
        },
        {
          cursor: "c2",
          node: {
            __typename: "TeamInstance",
            id: 11,
            name: "Team Beta",
            description: null,
            roster: [],
            guests: [],
            metadata: {
              __typename: "BasketballParticipantMetadata",
              score: 38,
            },
          },
        },
      ],
      pageInfo: {
        hasPreviousPage: false,
        hasNextPage: false,
        startCursor: "c1",
        endCursor: "c2",
      },
    },
    media: {
      edges: [],
      pageInfo: {
        hasPreviousPage: false,
        hasNextPage: false,
        startCursor: null,
        endCursor: null,
      },
    },
    ...plannedGameFields,
    ...overrides,
  };
}

async function renderHero(overrides: Partial<GameDetail>) {
  return render(await GameDetailHero({ game: makeGame(overrides), locationText: null }));
}

function normalized(text: string | null | undefined): string {
  return (text ?? "").replace(/\s+/g, " ").trim();
}

function dateRow(container: HTMLElement): HTMLElement {
  const row = container.querySelector("time")?.parentElement;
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

    const separator = container.querySelector('span[aria-hidden="true"]');
    expect(separator).toHaveTextContent("·");
    expect(normalized(separator?.nextSibling?.textContent)).toBe("Recorded by");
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
    expect(row.textContent).not.toContain("Played");
    expect(normalized(screen.getByTestId("formatted-date").textContent)).toBe(
      "Tuesday, Mar 10, 2026, 7:00 PM UTC",
    );
  });
});
