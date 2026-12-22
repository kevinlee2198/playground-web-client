import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));

vi.mock("@/hooks/use-game-subscription", () => ({
  useGameSubscription: vi.fn(),
}));

vi.mock("@/components/game/game-stats", () => ({
  GameStats: ({ basketballStats, tennisStats }: GameStatsRows) => (
    <p>{`basketball ${JSON.stringify(basketballStats)}, tennis ${JSON.stringify(tennisStats)}`}</p>
  ),
}));
vi.mock("@/components/game/game-detail-actions", () => ({
  GameDetailActions: () => null,
}));
vi.mock("@/components/game/game-media-section", () => ({
  GameMediaSection: () => null,
}));
vi.mock("@/components/game/game-participants", () => ({
  GameParticipants: () => null,
}));
vi.mock("@/components/game/invitation-action-card", () => ({
  InvitationActionCard: ({ isTeamBased }: { isTeamBased: boolean | null }) => (
    <p>{`team based: ${isTeamBased}`}</p>
  ),
}));

import { GameDetailClient } from "@/components/game/live/game-detail-client";
import type { GameStatsRows } from "@/components/game/game-stats";
import { GameInvitationStatus } from "@/graphql/enums.generated";
import type { GameDetailFragment } from "@/components/game/live/game-detail-client.generated";
import type { GameParticipant_IndividualParticipant_Fragment } from "@/graphql/game.generated";
import type { UserRef } from "@/lib/types/game";
import { unknownSport } from "../../../helpers/unknown-sport";

const alice: UserRef = {
  __typename: "User",
  id: "7",
  displayName: "Alice",
  username: "alice",
  profilePicture: null,
};

function singlesGame(secondSide: GameParticipant_IndividualParticipant_Fragment["participant"]): GameDetailFragment {
  return {
    id: "1",
    sportType: "TENNIS",
    metadata: {
      __typename: "TennisGameMetadata",
      tennisFormat: "SINGLES",
      tennisBestOf: 3,
      tiebreakFinalSet: true,
    },
    gameStatus: "COMPLETE",
    visibility: "PUBLIC",
    viewerInvitation: null,
    viewerCan: { addMedia: false, moderateMedia: false },
    participants: {
      edges: [
        {
          node: {
            __typename: "IndividualParticipant",
            id: "1",
            participant: { ...alice, id: "8", displayName: "Bea", username: "bea" },
            metadata: null,
          },
        },
        {
          node: {
            __typename: "IndividualParticipant",
            id: "2",
            participant: secondSide,
            metadata: null,
          },
        },
      ],
    },
  } as unknown as GameDetailFragment;
}

function client(game: GameDetailFragment, stats: GameStatsRows = {}) {
  return (
    <GameDetailClient
      game={game}
      initialMedia={[]}
      initialMediaPageInfo={{ hasNextPage: false, endCursor: null }}
      initialStats={stats}
      currentUserId="7"
    >
      {null}
    </GameDetailClient>
  );
}

function announcement(container: HTMLElement): string | null {
  return container.querySelector('[aria-live="polite"]')?.textContent ?? null;
}

describe("GameDetailClient live announcements", () => {
  it("announces a removal when a singles side's player becomes a former player", () => {
    const { container, rerender } = render(client(singlesGame(alice)));

    rerender(client(singlesGame(null)));

    expect(announcement(container)).toBe("game.live.participantRemoved");
  });

  it("announces nothing when the sides are unchanged", () => {
    const { container, rerender } = render(client(singlesGame(alice)));

    rerender(client(singlesGame(alice)));

    expect(announcement(container)).toBe("");
  });
});

describe("GameDetailClient invitation", () => {
  const viewerInvitation = {
    id: "i1",
    status: GameInvitationStatus.ACCEPTED,
    inviter: { id: "9", displayName: "Olive" },
  };

  it("tells the invitation card that singles is not played in teams", () => {
    render(client({ ...singlesGame(null), viewerInvitation }));

    expect(screen.getByText("team based: false")).toBeInTheDocument();
  });

  it("does not claim to know how an unknown sport is played", () => {
    render(client({ ...singlesGame(null), ...unknownSport, viewerInvitation }));

    expect(screen.getByText("team based: null")).toBeInTheDocument();
  });
});

describe("GameDetailClient stats", () => {
  it("passes a failed read on as failed, and the rows once the page has loaded again", () => {
    const { rerender } = render(
      client(singlesGame(alice), { basketballStats: null, tennisStats: null }),
    );
    expect(screen.getByText("basketball null, tennis null")).toBeInTheDocument();

    rerender(client(singlesGame(alice), { basketballStats: [], tennisStats: [] }));

    expect(screen.getByText("basketball [], tennis []")).toBeInTheDocument();
  });
});
