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
  answers: Pick<Partial<GameDetailFragment>, "canAddTeam" | "canJoin"> = {},
) {
  const participants: Participants = {
    ...teams,
    edges: nodes.map((node) => ({ cursor: node.id, node })),
  };
  const game = basketballGameDetail({
    ...unknownSport,
    participants,
    canAddParticipants: true,
    ...answers,
  });
  return renderWithMessages(<GameParticipants game={game} currentUserId="99" />);
}

function offered() {
  return screen
    .queryAllByRole("button", { name: /add|join/i })
    .map((button) => button.textContent);
}

it.each([
  { canJoin: true, buttons: ["Join Game"] },
  { canJoin: false, buttons: [] },
])(
  "lists the individuals of an unknown sport as individuals, and offers $buttons when canJoin is $canJoin",
  ({ canJoin, buttons }) => {
    renderParticipants([mockIndividual({ participant: mockUserRef("1", "Alice") })], { canJoin });

    expect(screen.getByRole("link", { name: "Alice" })).toBeInTheDocument();
    expect(offered()).toEqual(buttons);
  },
);

it("lists the teams of an unknown sport as teams, with Add Team, and Join Team where it is open", () => {
  renderParticipants(
    [
      mockTeam({ id: "a", name: "Team Alpha", roster: [mockUserRef("1", "Alice")], canJoin: true }),
      mockTeam({ id: "b", name: "Team Beta", roster: [mockUserRef("2", "Bob")], canJoin: false }),
    ],
    { canAddTeam: true },
  );

  expect(screen.getByText("Team Alpha")).toBeInTheDocument();
  expect(screen.getByText("Team Beta")).toBeInTheDocument();
  expect(offered()).toEqual(["Add Team", "Join Team"]);
});

it.each([
  { answers: {}, buttons: [] },
  { answers: { canAddTeam: true }, buttons: ["Add Team"] },
  { answers: { canJoin: true }, buttons: ["Join Game"] },
])(
  "says once that an unknown sport has no participants, and offers $buttons when the server allows $answers",
  ({ answers, buttons }) => {
    renderParticipants([], answers);

    expect(screen.getAllByText(/no participants/i)).toHaveLength(1);
    expect(offered()).toEqual(buttons);
  },
);
