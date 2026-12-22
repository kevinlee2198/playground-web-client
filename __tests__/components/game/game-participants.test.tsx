import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { gameViewerCan } from "../../helpers/game-viewer-can";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string, values?: Record<string, unknown>) => {
    const map: Record<string, string> = {
      "game.participants.title": "Participants",
      "game.participants.addTeam": "Add Team",
      "game.participants.noParticipants": "No participants",
      "game.participants.leaveTeam": "Leave Team",
      "game.participants.hiddenPlayer": "Hidden player",
      "game.participants.currentUser": "You",
      "game.participants.removeMember": "Remove member",
    };
    return key === "game.participants.memberCount"
      ? `${values?.count} members`
      : (map[key] ?? key);
  },
}));

vi.mock("@/components/game/add-team-form", () => ({
  AddTeamForm: () => <div />,
}));

vi.mock("@/app/[locale]/game/participant-actions", () => ({
  joinTeam: vi.fn(() => Promise.resolve({ success: true })),
  leaveTeam: vi.fn(() => Promise.resolve({ success: true })),
  removeTeamParticipant: vi.fn(() => Promise.resolve({ success: true })),
}));

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}));

vi.mock("@/components/ui/toast", () => ({
  toast: { add: vi.fn() },
}));

vi.mock("@/components/game/individual-participant-list", () => ({
  IndividualParticipantList: () => <div />,
}));

import { GameParticipants } from "@/components/game/game-participants";
import type { GameDetailFragment } from "@/components/game/live/game-detail-client.generated";
import type { GameParticipant_TeamInstance_Fragment } from "@/graphql/game.generated";

const myTeam: GameParticipant_TeamInstance_Fragment = {
  __typename: "TeamInstance",
  id: "7",
  name: "Hawks",
  roster: [
    {
      __typename: "User",
      id: "1",
      displayName: "Me",
      username: "me",
      profilePicture: null,
    },
  ],
  guests: [],
  metadata: null,
};

const teamWithHidden: GameParticipant_TeamInstance_Fragment = {
  ...myTeam,
  roster: [...myTeam.roster, { __typename: "HiddenUser" }],
};

function renderParticipants(
  viewerCan: Partial<GameDetailFragment["viewerCan"]>,
  teams: GameParticipant_TeamInstance_Fragment[] = [],
) {
  const game = {
    id: "1",
    sportType: "BASEBALL",
    metadata: { __typename: "BaseballGameMetadata" },
    gameStatus: "SCHEDULED",
    visibility: "PUBLIC",
    viewerGameRole: null,
    viewerInvitation: null,
    participants: { edges: teams.map((node) => ({ node })) },
    viewerCan: gameViewerCan(viewerCan),
  } as unknown as GameDetailFragment;
  return render(<GameParticipants game={game} currentUserId="1" />);
}

describe("GameParticipants Add Team", () => {
  it("PUBLIC non-manager with join=true sees no Add Team", () => {
    renderParticipants({ join: true, addParticipants: false });
    expect(screen.queryByText("Add Team")).toBeNull();
  });

  it("manager sees Add Team", () => {
    renderParticipants({ addParticipants: true });
    expect(screen.getByText("Add Team")).toBeTruthy();
  });
});

describe("GameParticipants Leave team", () => {
  it('hides "Leave team" when viewerCan.leave is false, for a viewer on the team', () => {
    renderParticipants({ leave: false }, [myTeam]);
    expect(screen.queryByRole("button", { name: "Leave Team" })).toBeNull();
  });

  it('shows "Leave team" when viewerCan.leave is true', () => {
    renderParticipants({ leave: true }, [myTeam]);
    expect(screen.getByRole("button", { name: "Leave Team" })).toBeTruthy();
  });
});

describe("GameParticipants hidden team member", () => {
  it("shows a hidden team member as Hidden player, without a link, a You badge or a remove control", () => {
    renderParticipants({ addParticipants: true }, [teamWithHidden]);
    const hiddenName = screen.getByText("Hidden player");
    expect(hiddenName.closest("a")).toBeNull();
    expect(screen.getAllByText("You")).toHaveLength(1);
    expect(
      screen.getAllByRole("button", { name: "Remove member" }),
    ).toHaveLength(1);
    expect(
      hiddenName.parentElement?.querySelector(
        '[data-slot="avatar"][aria-hidden="true"]',
      ),
    ).not.toBeNull();
  });

  it("counts a hidden member in the team size", () => {
    renderParticipants({ addParticipants: true }, [teamWithHidden]);
    expect(screen.getByText("2 members")).toBeTruthy();
  });

  it("lists a team whose only members are hidden instead of showing the empty state", () => {
    renderParticipants({ join: true }, [
      { ...myTeam, name: null, roster: [{ __typename: "HiddenUser" }] },
    ]);
    expect(screen.getByText("Hidden player")).toBeTruthy();
    expect(screen.queryByText("game.participants.noMembersYet")).toBeNull();
  });
});
