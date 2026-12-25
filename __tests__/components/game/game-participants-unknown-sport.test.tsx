import { screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import type { GameDetailFragment } from "@/components/game/live/game-detail-client.generated";
import type { GameParticipantFragment } from "@/graphql/game.generated";
import { basketballGameDetail } from "../../helpers/basketball-game-detail";
import { gameViewerCan } from "../../helpers/game-viewer-can";
import { renderWithMessages } from "../../helpers/render-with-messages";
import { unknownSport } from "../../helpers/unknown-sport";

vi.mock("@/app/[locale]/game/participant-actions", () => ({}));
vi.mock("@/components/game/add-team-form", () => ({ AddTeamForm: () => null }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn() } }));
vi.mock("@/i18n/navigation", () => ({
  useRouter: vi.fn(),
  Link: ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}));

import { GameParticipants } from "@/components/game/game-participants";

const teams = basketballGameDetail().participants;

function individual(id: string, displayName: string): GameParticipantFragment {
  return {
    __typename: "IndividualParticipant",
    id: `p${id}`,
    participant: {
      __typename: "User",
      id,
      displayName,
      username: displayName.toLowerCase(),
      profilePicture: null,
    },
    metadata: null,
  };
}

function renderParticipants(nodes: GameParticipantFragment[]) {
  const participants: GameDetailFragment["participants"] = {
    ...teams,
    edges: nodes.map((node) => ({ cursor: node.id, node })),
  };
  const game = basketballGameDetail({
    ...unknownSport,
    participants,
    viewerCan: gameViewerCan({ join: true, addParticipants: true }),
  });
  return renderWithMessages(<GameParticipants game={game} currentUserId="99" />);
}

function expectNoAddOrJoin() {
  expect(screen.queryByRole("button", { name: /add|join/i })).toBeNull();
}

it("lists the individuals of an unknown sport as individuals, with no add or join action", () => {
  renderParticipants([individual("1", "Alice")]);

  expect(screen.getByRole("link", { name: "Alice" })).toBeInTheDocument();
  expectNoAddOrJoin();
});

it("lists the teams of an unknown sport as teams, with no add or join action", () => {
  renderParticipants(teams.edges.slice(0, 1).map((edge) => edge.node));

  expect(screen.getByText("Team Alpha")).toBeInTheDocument();
  expectNoAddOrJoin();
});

it("says once that an unknown sport has no participants, with no add or join action", () => {
  renderParticipants([]);

  expect(screen.getAllByText(/no participants/i)).toHaveLength(1);
  expectNoAddOrJoin();
});
