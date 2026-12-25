import { screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import type { GameDetailFragment } from "@/components/game/live/game-detail-client.generated";
import type { GameParticipant_IndividualParticipant_Fragment } from "@/graphql/game.generated";
import { mockTeam } from "../../../tests/fixtures/mock-data/games";
import { basketballGameDetail } from "../../helpers/basketball-game-detail";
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

type Participants = GameDetailFragment["participants"];

const teams = basketballGameDetail().participants;

function individual(id: string, displayName: string): GameParticipant_IndividualParticipant_Fragment {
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

function renderParticipants(nodes: Participants["edges"][number]["node"][]) {
  const participants: Participants = {
    ...teams,
    edges: nodes.map((node) => ({ cursor: node.id, node })),
  };
  const game = basketballGameDetail({
    ...unknownSport,
    participants,
    canJoin: true,
    canAddParticipants: true,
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
  renderParticipants([mockTeam({ name: "Team Alpha", canJoin: true })]);

  expect(screen.getByText("Team Alpha")).toBeInTheDocument();
  expectNoAddOrJoin();
});

it("says once that an unknown sport has no participants, with no add or join action", () => {
  renderParticipants([]);

  expect(screen.getAllByText(/no participants/i)).toHaveLength(1);
  expectNoAddOrJoin();
});
