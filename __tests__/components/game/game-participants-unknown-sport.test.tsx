import { screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import type { GameDetailFragment } from "@/components/game/live/game-detail-client.generated";
import { mockIndividual, mockTeam, mockUserRef } from "../../../tests/fixtures/mock-data/games";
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

function renderParticipants(
  nodes: Participants["edges"][number]["node"][],
  { canAddTeam = false } = {},
) {
  const participants: Participants = {
    ...teams,
    edges: nodes.map((node) => ({ cursor: node.id, node })),
  };
  const game = basketballGameDetail({
    ...unknownSport,
    participants,
    canJoin: true,
    canAddParticipants: true,
    canAddTeam,
  });
  return renderWithMessages(<GameParticipants game={game} currentUserId="99" />);
}

function expectNoAddOrJoin() {
  expect(screen.queryByRole("button", { name: /add|join/i })).toBeNull();
}

it("lists the individuals of an unknown sport as individuals, with no add or join action", () => {
  renderParticipants([mockIndividual({ participant: mockUserRef("1", "Alice") })]);

  expect(screen.getByRole("link", { name: "Alice" })).toBeInTheDocument();
  expectNoAddOrJoin();
});

it("lists the teams of an unknown sport as teams, with Add Team and no join action", () => {
  renderParticipants([mockTeam({ name: "Team Alpha", canJoin: true })], { canAddTeam: true });

  expect(screen.getByText("Team Alpha")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Add Team" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /join/i })).toBeNull();
});

it("says once that an unknown sport has no participants, with no add or join action", () => {
  renderParticipants([]);

  expect(screen.getAllByText(/no participants/i)).toHaveLength(1);
  expectNoAddOrJoin();
});
