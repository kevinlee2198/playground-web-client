import { screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import type { GameDetailFragment } from "@/features/game/game-detail.generated";
import { ParticipationType } from "@/graphql/enums.generated";
import {
  mockAthletes,
  mockSingles,
  mockTeam,
  mockUserRef,
  type MockSide,
} from "../../../tests/fixtures/mock-data/games";
import { basketballGameDetail } from "../../helpers/basketball-game-detail";
import { renderWithMessages } from "../../helpers/render-with-messages";
import { StatsStoreProvider } from "@/features/stats/stats-grid/use-stats-store";
import { storeOf } from "../../helpers/sortable-stats-grid";
import { unknownSport } from "../../helpers/unknown-sport";

vi.mock("@/features/game-page/participant-actions", () => ({}));
vi.mock("@/features/game-page/add-team-form", () => ({ AddTeamForm: () => null }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn() } }));
vi.mock("@/i18n/navigation", () => ({
  useRouter: vi.fn(),
  Link: ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}));

import { GameParticipants } from "@/features/game-page/game-participants";

function renderParticipants(
  participationType: ParticipationType,
  sides: MockSide[],
  answers: Pick<Partial<GameDetailFragment>, "canAddTeam" | "canJoin"> = {},
) {
  const game = basketballGameDetail({
    ...unknownSport,
    participationType,
    sides,
    canAddParticipants: true,
    ...answers,
  });
  return renderWithMessages(
    <StatsStoreProvider value={storeOf({})}>
      <GameParticipants game={game} isComing={false} currentUserId="99" />
    </StatsStoreProvider>,
  );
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
    renderParticipants("INDIVIDUAL", [mockSingles(mockUserRef("1", "Alice"))], { canJoin });

    expect(screen.getByRole("link", { name: "Alice" })).toBeInTheDocument();
    expect(offered()).toEqual(buttons);
  },
);

it("lists the teams of an unknown sport as teams, with Add Team, and Join Team where it is open", () => {
  renderParticipants(
    "TEAM",
    [
      mockTeam({
        id: "a",
        name: "Team Alpha",
        athletes: mockAthletes(mockUserRef("1", "Alice")),
        canJoin: true,
      }),
      mockTeam({ id: "b", name: "Team Beta", athletes: mockAthletes(mockUserRef("2", "Bob")) }),
    ],
    { canAddTeam: true },
  );

  expect(screen.getByText("Team Alpha")).toBeInTheDocument();
  expect(screen.getByText("Team Beta")).toBeInTheDocument();
  expect(offered()).toEqual(["Add Team", "Join Team"]);
});

it.each([
  { participationType: ParticipationType.TEAM, answers: {}, buttons: [] },
  {
    participationType: ParticipationType.TEAM,
    answers: { canAddTeam: true },
    buttons: ["Add Team"],
  },
  {
    participationType: ParticipationType.INDIVIDUAL,
    answers: { canJoin: true },
    buttons: ["Join Game"],
  },
])(
  "says once that an unknown $participationType game has no participants, and offers $buttons when the server allows $answers",
  ({ participationType, answers, buttons }) => {
    renderParticipants(participationType, [], answers);

    expect(screen.getAllByText(/no participants/i)).toHaveLength(1);
    expect(offered()).toEqual(buttons);
  },
);
