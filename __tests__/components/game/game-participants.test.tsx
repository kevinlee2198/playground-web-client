import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { gameViewerCan } from "../../helpers/game-viewer-can";
import { renderWithMessages } from "../../helpers/render-with-messages";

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

import { leaveTeam, removeTeamParticipant } from "@/app/[locale]/game/participant-actions";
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
  gameStatus = "SCHEDULED",
) {
  const game = {
    id: "1",
    sportType: "BASEBALL",
    metadata: { __typename: "BaseballGameMetadata" },
    gameStatus,
    visibility: "PUBLIC",
    viewerGameRole: null,
    viewerInvitation: null,
    participants: { edges: teams.map((node) => ({ node })) },
    viewerCan: gameViewerCan(viewerCan),
  } as unknown as GameDetailFragment;
  return renderWithMessages(<GameParticipants game={game} currentUserId="1" />);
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
    expect(screen.queryByText("This team is waiting for members")).toBeNull();
  });
});

describe("GameParticipants guests", () => {
  const gus = { __typename: "GuestParticipant", id: "1", displayName: "Gus" } as const;

  it("lists a team's guests after its members, without a link or a remove control, and counts them", () => {
    renderParticipants({ addParticipants: true }, [{ ...myTeam, guests: [gus] }]);

    const guestName = screen.getByText("Gus");
    expect(
      screen.getByRole("link", { name: "Me" }).compareDocumentPosition(guestName),
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(guestName.closest("a")).toBeNull();
    expect(screen.getAllByRole("button", { name: "Remove member" })).toHaveLength(1);
    expect(screen.getByText("2 members")).toBeInTheDocument();
  });

  it("lists a team of only guests instead of showing the empty state", () => {
    renderParticipants({}, [{ ...myTeam, roster: [], guests: [gus] }]);

    expect(screen.getByText("Gus")).toBeInTheDocument();
    expect(screen.getByText("1 member")).toBeInTheDocument();
    expect(screen.queryByText("This team is waiting for members")).toBeNull();
  });
});

describe("GameParticipants busy words", () => {
  it("says Removing… on the Remove button while a team member is removed", async () => {
    vi.mocked(leaveTeam).mockReturnValueOnce(new Promise(() => {}));
    renderParticipants({ addParticipants: true }, [myTeam]);
    fireEvent.click(screen.getByRole("button", { name: "Remove member" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Remove member" });

    fireEvent.click(within(dialog).getByRole("button", { name: "Remove" }));

    expect(await within(dialog).findByRole("button", { name: "Removing…" })).toBeDisabled();
  });

  it("says Removing… on the Remove Team button while a team is removed", async () => {
    vi.mocked(removeTeamParticipant).mockReturnValueOnce(new Promise(() => {}));
    renderParticipants({ addParticipants: true }, [myTeam]);
    fireEvent.click(screen.getByRole("button", { name: "Team options" }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Remove Team" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Remove Team" });

    fireEvent.click(within(dialog).getByRole("button", { name: "Remove Team" }));

    expect(await within(dialog).findByRole("button", { name: "Removing…" })).toBeDisabled();
  });

  it("says Leaving… on the Leave Team button while the viewer leaves a team", async () => {
    vi.mocked(leaveTeam).mockReturnValueOnce(new Promise(() => {}));
    renderParticipants({ leave: true }, [myTeam], "IN_PROGRESS");
    fireEvent.click(screen.getByRole("button", { name: "Leave Team" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Leave Team" });

    fireEvent.click(within(dialog).getByRole("button", { name: "Leave Team" }));

    expect(await within(dialog).findByRole("button", { name: "Leaving…" })).toBeDisabled();
  });
});
