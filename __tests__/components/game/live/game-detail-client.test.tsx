import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));

vi.mock("@/hooks/use-game-subscription", () => ({
  useGameSubscription: vi.fn(),
}));

vi.mock("@/components/game/game-stats", () => ({ GameStats: () => null }));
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
  InvitationActionCard: () => null,
}));

import { GameDetailClient } from "@/components/game/live/game-detail-client";
import type { GameDetail, IndividualParticipantWho } from "@/lib/types/game";

const alice: IndividualParticipantWho = {
  __typename: "User",
  id: 7,
  displayName: "Alice",
  username: "alice",
  profilePicture: null,
};

function singlesGame(secondSide: IndividualParticipantWho | null): GameDetail {
  return {
    id: 1,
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
    media: { edges: [], pageInfo: { hasNextPage: false, endCursor: null } },
    participants: {
      edges: [
        {
          cursor: "c1",
          node: {
            __typename: "IndividualParticipant",
            id: 1,
            participant: { ...alice, id: 8, displayName: "Bea", username: "bea" },
            metadata: null,
          },
        },
        {
          cursor: "c2",
          node: {
            __typename: "IndividualParticipant",
            id: 2,
            participant: secondSide,
            metadata: null,
          },
        },
      ],
    },
  } as unknown as GameDetail;
}

function renderClient(game: GameDetail) {
  return render(
    <GameDetailClient game={game} initialBasketballStats={[]} currentUserId={7}>
      {null}
    </GameDetailClient>,
  );
}

function rerenderClient(
  rerender: ReturnType<typeof render>["rerender"],
  game: GameDetail,
) {
  rerender(
    <GameDetailClient game={game} initialBasketballStats={[]} currentUserId={7}>
      {null}
    </GameDetailClient>,
  );
}

function announcement(container: HTMLElement): string | null {
  return container.querySelector('[aria-live="polite"]')?.textContent ?? null;
}

describe("GameDetailClient live announcements", () => {
  it("announces a removal when a singles side's player becomes a former player", () => {
    const { container, rerender } = renderClient(singlesGame(alice));

    rerenderClient(rerender, singlesGame(null));

    expect(announcement(container)).toBe("game.live.participantRemoved");
  });

  it("announces nothing when the sides are unchanged", () => {
    const { container, rerender } = renderClient(singlesGame(alice));

    rerenderClient(rerender, singlesGame(alice));

    expect(announcement(container)).toBe("");
  });
});
