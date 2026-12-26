import { act, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));

const { useGameSubscription, requestCatchUp } = vi.hoisted(() => ({
  useGameSubscription: vi.fn(),
  requestCatchUp: vi.fn(),
}));
vi.mock("@/hooks/use-game-subscription", () => ({ useGameSubscription }));
vi.mock("@/lib/auth-client", () => ({ signInWithKeycloak: vi.fn() }));

vi.mock("@/components/game/game-stats", async () => {
  const { useFailedCategories, useStatsRow } = await import(
    "@/components/game/stats-grid/use-stats-store"
  );
  const categories = ["TENNIS"] as const;
  return {
    GameStats: ({ game }: { game: GameDetailFragment }) => {
      const failed = useFailedCategories(categories);
      const aces = useStatsRow("TENNIS", "7")?.server?.aces;
      return <p>{`${game.gameStatus}, failed: ${failed}, Alice's aces: ${aces}`}</p>;
    },
  };
});
vi.mock("@/components/game/game-detail-actions", () => ({
  GameDetailActions: () => null,
}));
vi.mock("@/components/game/game-media-section", () => ({
  GameMediaSection: ({
    canContribute,
    canModerateMedia,
  }: {
    canContribute: boolean;
    canModerateMedia: boolean;
  }) => <p>{`add media: ${canContribute}, moderate media: ${canModerateMedia}`}</p>,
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
import type { GameStatsSnapshot } from "@/lib/stats/categories";
import { GameInvitationStatus } from "@/graphql/enums.generated";
import type { GameDetailFragment } from "@/components/game/live/game-detail-client.generated";
import type {
  GameLiveFragment,
  GameParticipant_IndividualParticipant_Fragment,
} from "@/graphql/game.generated";
import type { UserRef } from "@/lib/types/game";
import {
  mockGameStats,
  mockTennisStatsRow,
} from "../../../../tests/fixtures/mock-data/game-stats";
import { nothingAllowed } from "../../../../tests/fixtures/mock-data/games";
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
    revision: 5,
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
    ...nothingAllowed,
    participants: {
      edges: [
        {
          node: {
            __typename: "IndividualParticipant",
            id: "1",
            participant: { ...alice, id: "8", displayName: "Bea", username: "bea" },
            score: null,
          },
        },
        {
          node: {
            __typename: "IndividualParticipant",
            id: "2",
            participant: secondSide,
            score: null,
          },
        },
      ],
    },
  } as unknown as GameDetailFragment;
}

function client(
  game: GameDetailFragment,
  stats: GameStatsSnapshot = {},
  currentUserId: string | null = "7",
) {
  return (
    <GameDetailClient
      game={game}
      initialMedia={[]}
      initialMediaPageInfo={{ hasNextPage: false, endCursor: null }}
      initialStats={stats}
      currentUserId={currentUserId}
    >
      {null}
    </GameDetailClient>
  );
}

type Handlers = Parameters<
  typeof import("@/hooks/use-game-subscription").useGameSubscription
>[1];

function live(): Handlers {
  return useGameSubscription.mock.lastCall![1];
}

beforeEach(() => {
  requestCatchUp.mockReset();
  useGameSubscription.mockReturnValue({ state: { status: "live" }, requestCatchUp });
});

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

  it("takes the invitation away when an update no longer has it", () => {
    render(client({ ...singlesGame(null), viewerInvitation }));
    expect(screen.getByText(/team based/)).toBeInTheDocument();

    act(() => {
      live().onGame(singlesGame(null));
    });

    expect(screen.queryByText(/team based/)).not.toBeInTheDocument();
  });

  it("tells the invitation card that singles is not played in teams", () => {
    render(client({ ...singlesGame(null), viewerInvitation }));

    expect(screen.getByText("team based: false")).toBeInTheDocument();
  });

  it("does not claim to know how an unknown sport is played", () => {
    render(client({ ...singlesGame(null), ...unknownSport, viewerInvitation }));

    expect(screen.getByText("team based: null")).toBeInTheDocument();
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

describe("GameDetailClient snapshots", () => {
  const aces = (count: number, version = 0) => [
    { ...mockTennisStatsRow({ aces: count, version }), user: alice },
  ];
  const at = (revision: number, gameStatus = "COMPLETE") =>
    ({ ...singlesGame(alice), revision, gameStatus }) as GameDetailFragment;
  const shown = () => screen.getByText(/failed/).textContent;

  it("tells a failed read from one without rows, once the page has loaded again", () => {
    const { rerender } = render(client(singlesGame(alice), { TENNIS: null }));
    expect(shown()).toBe("COMPLETE, failed: TENNIS, Alice's aces: undefined");

    rerender(client(singlesGame(alice), { TENNIS: aces(2) }));

    expect(shown()).toBe("COMPLETE, failed: , Alice's aces: 2");
  });

  function startCatchUp() {
    const apply = live().onCatchUpStart();
    return (game: GameDetailFragment, stats: GameStatsSnapshot) => {
      let isApplied: boolean | undefined;
      act(() => {
        isApplied = apply({ game, stats });
      });
      return isApplied;
    };
  }

  function catchUp(game: GameDetailFragment, stats: GameStatsSnapshot) {
    return startCatchUp()(game, stats);
  }

  it("applies a catch-up's game and stats, and says so", () => {
    render(client(at(5), { TENNIS: aces(1) }));

    expect(catchUp(at(6, "FINALIZED"), { TENNIS: aces(3, 1) })).toBe(true);

    expect(shown()).toBe("FINALIZED, failed: , Alice's aces: 3");
  });

  it("drops a catch-up older than an event it has applied, stats included, and says so", () => {
    render(client(at(5), { TENNIS: aces(1) }));
    act(() => live().onGame(at(8, "FINALIZED")));

    expect(catchUp(at(7), { TENNIS: aces(3, 1) })).toBe(false);

    expect(shown()).toBe("FINALIZED, failed: , Alice's aces: 1");
  });

  it("takes away stats a catch-up no longer has, unless they came during its read", () => {
    render(client(at(5), { TENNIS: aces(1) }));

    catchUp(at(5), { TENNIS: [] });
    expect(shown()).toBe("COMPLETE, failed: , Alice's aces: undefined");

    const applySlower = startCatchUp();
    catchUp(at(5), { TENNIS: aces(4) });
    applySlower(at(5), { TENNIS: [] });
    expect(shown()).toBe("COMPLETE, failed: , Alice's aces: 4");
  });

  it("keeps stats that new page data does not have", () => {
    const { rerender } = render(client(at(5), { TENNIS: aces(1) }));

    rerender(client(at(6), { TENNIS: [] }));

    expect(shown()).toBe("COMPLETE, failed: , Alice's aces: 1");
  });

  it("drops page data older than what came live, and asks for a catch-up in its place", () => {
    const { rerender } = render(client(at(5), { TENNIS: aces(1) }));
    act(() => live().onGame(at(8, "FINALIZED")));

    rerender(client(at(6), { TENNIS: aces(3, 1) }));

    expect(shown()).toBe("FINALIZED, failed: , Alice's aces: 1");
    expect(requestCatchUp).toHaveBeenCalledTimes(1);
  });

  it("asks for no catch-up when the page data is applied", () => {
    const { rerender } = render(client(at(5), { TENNIS: aces(1) }));

    rerender(client(at(5), { TENNIS: aces(3, 1) }));

    expect(shown()).toBe("COMPLETE, failed: , Alice's aces: 3");
    expect(requestCatchUp).not.toHaveBeenCalled();
  });

  it("drops the stats of a player an event removed", () => {
    render(client(at(5), { TENNIS: aces(1) }));

    act(() => live().onGame({ ...singlesGame(null), revision: 6 }));

    expect(shown()).toBe("COMPLETE, failed: , Alice's aces: undefined");
  });

  it("says whether it applied an event's game", () => {
    render(client(at(5)));
    let outcomes: boolean[] = [];

    act(() => {
      outcomes = [6, 6, 5].map((revision) => live().onGame(at(revision)));
    });

    expect(outcomes).toEqual([true, true, false]);
  });

  it("keeps the players of an update when the event applied right after it is missing its own", () => {
    render(client({ ...singlesGame(null), revision: 5 }));

    act(() => {
      live().onGame(at(6));
      live().onGame({ ...at(7), participants: null } as unknown as GameLiveFragment);
    });
    act(() => live().onGame(at(8)));

    expect(requestCatchUp).toHaveBeenCalledTimes(1);
  });

  it("asks for a catch-up when an event adds a player, whose earlier stats it does not bring", () => {
    render(client(at(5), { TENNIS: aces(1) }));
    act(() => live().onGame({ ...singlesGame(null), revision: 6 }));
    expect(requestCatchUp).not.toHaveBeenCalled();

    act(() => live().onGame(at(7)));

    expect(requestCatchUp).toHaveBeenCalledTimes(1);
  });

  it("asks for none when the players are the same, or the event is too old to be applied", () => {
    render(client({ ...singlesGame(null), revision: 5 }));

    act(() => live().onGame({ ...singlesGame(null), revision: 6 }));
    act(() => live().onGame(at(4)));

    expect(requestCatchUp).not.toHaveBeenCalled();
  });

  it("asks for none when a catch-up adds the player, and the stats with them", () => {
    render(client({ ...singlesGame(null), revision: 5 }));

    catchUp(at(6), { TENNIS: aces(3) });

    expect(shown()).toBe("COMPLETE, failed: , Alice's aces: 3");
    expect(requestCatchUp).not.toHaveBeenCalled();
  });

  it("keeps its players when an event's participants are missing", () => {
    render(client(at(5), { TENNIS: aces(1) }));

    act(() => live().onGame({ ...at(6), participants: null } as unknown as GameLiveFragment));

    expect(shown()).toBe("COMPLETE, failed: , Alice's aces: 1");
  });

  it("shows the stats an event brings, and leaves the categories it does not bring", () => {
    render(client(at(5), { TENNIS: aces(1) }));

    act(() => live().onStats(mockGameStats({ TENNIS: aces(3, 1) })));
    expect(shown()).toBe("COMPLETE, failed: , Alice's aces: 3");

    act(() => live().onStats(mockGameStats()));
    expect(shown()).toBe("COMPLETE, failed: , Alice's aces: 3");
  });
});

describe("GameDetailClient when live updates have stopped", () => {
  it.each([
    [true, "7"],
    [false, null],
  ])("knows whether the viewer is signed in: %s", (isSignedIn, currentUserId) => {
    useGameSubscription.mockReturnValue({
      state: { status: "stopped", reason: "other" },
      requestCatchUp,
    });

    render(client(singlesGame(alice), {}, currentUserId));

    expect(screen.getByRole("button", { name: "common.live.reload" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "auth.signIn" }) === null).toBe(isSignedIn);
  });
});
