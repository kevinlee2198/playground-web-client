import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";

vi.mock("@/app/[locale]/game/participant-actions", () => ({ updateParticipantScores: vi.fn() }));
vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "alice" }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn() } }));

import { updateParticipantScores } from "@/app/[locale]/game/participant-actions";
import { GameScoreBlock } from "@/components/game/game-score-block";
import type { GameDetailFragment } from "@/components/game/live/game-detail-client.generated";
import { toast } from "@/components/ui/toast";
import { GameStatus, SportType } from "@/graphql/enums.generated";
import type { ParticipantMetadataFragment } from "@/graphql/game.generated";
import type { ParticipantMetadataInput } from "@/graphql/inputs.generated";
import { basketballGameDetail } from "../../helpers/basketball-game-detail";
import { gameViewerCan } from "../../helpers/game-viewer-can";
import { renderWithMessages } from "../../helpers/render-with-messages";

type Outcome = Awaited<ReturnType<typeof updateParticipantScores>>;

const worked: Outcome = {
  kind: "worked",
  data: { __typename: "UpdateGameParticipantsResponse" },
};
const failed: Outcome = { kind: "failed" };
const inputError: Outcome = {
  kind: "refused",
  error: { __typename: "InputError", reference: "reference-1" },
};

const somethingWentWrong = "Something went wrong. Try again.";
const notSaved = "The result was confirmed. Your edits were not saved.";

const updateScores = vi.mocked(updateParticipantScores);

beforeEach(() => {
  updateScores.mockReset();
  vi.mocked(toast.add).mockReset();
});

function block(overrides: Partial<GameDetailFragment> = {}) {
  return (
    <GameScoreBlock
      game={basketballGameDetail({ viewerCan: gameViewerCan({ update: true }), ...overrides })}
      statusPill={<span id="game-status" tabIndex={-1} />}
    />
  );
}

function editScore(overrides?: Partial<GameDetailFragment>) {
  const view = renderWithMessages(block(overrides));
  fireEvent.click(screen.getByRole("button", { name: "Edit Score" }));
  return view;
}

function save() {
  fireEvent.click(screen.getByRole("button", { name: "Save Score" }));
}

function sides(metadata: ParticipantMetadataFragment[]): GameDetailFragment["participants"] {
  return {
    edges: metadata.map((sideMetadata, index) => ({
      node: {
        __typename: "TeamInstance",
        id: String(10 + index),
        name: `Team ${index}`,
        roster: [],
        guests: [],
        metadata: sideMetadata,
      },
    })),
  };
}

function holdAnswer() {
  const answer = Promise.withResolvers<Outcome>();
  updateScores.mockReturnValueOnce(answer.promise);
  onTestFinished(() => answer.resolve(failed));
  return (outcome: Outcome) => act(async () => answer.resolve(outcome));
}

const sports: [SportType, ParticipantMetadataFragment[], ParticipantMetadataInput[]][] = [
  [
    SportType.BASEBALL,
    [
      { __typename: "BaseballParticipantMetadata", score: 5 },
      { __typename: "BaseballParticipantMetadata", score: 3 },
    ],
    [{ baseball: { score: 5 } }, { baseball: { score: 3 } }],
  ],
  [
    SportType.BASKETBALL,
    [
      { __typename: "BasketballParticipantMetadata", score: 45 },
      { __typename: "BasketballParticipantMetadata", score: 38 },
    ],
    [{ basketball: { score: 45 } }, { basketball: { score: 38 } }],
  ],
  [
    SportType.FOOTBALL,
    [
      { __typename: "FootballParticipantMetadata", score: 21 },
      { __typename: "FootballParticipantMetadata", score: 14 },
    ],
    [{ football: { score: 21 } }, { football: { score: 14 } }],
  ],
  [
    SportType.PICKLEBALL,
    [
      { __typename: "PickleballParticipantMetadata", gamesWon: 1, games: [{ pointsScored: 11 }] },
      { __typename: "PickleballParticipantMetadata", gamesWon: 0, games: [{ pointsScored: 7 }] },
    ],
    [
      { pickleball: { gamesWon: 1, games: [{ pointsScored: 11 }] } },
      { pickleball: { gamesWon: 0, games: [{ pointsScored: 7 }] } },
    ],
  ],
  [
    SportType.TENNIS,
    [
      {
        __typename: "TennisParticipantMetadata",
        setsWon: 1,
        sets: [{ gamesWon: 7, tiebreakPoints: null }],
      },
      {
        __typename: "TennisParticipantMetadata",
        setsWon: 0,
        sets: [{ gamesWon: 6, tiebreakPoints: 4 }],
      },
    ],
    [
      { tennis: { setsWon: 1, sets: [{ gamesWon: 7 }] } },
      { tennis: { setsWon: 0, sets: [{ gamesWon: 6, tiebreakPoints: 4 }] } },
    ],
  ],
  [
    SportType.VOLLEYBALL,
    [
      { __typename: "VolleyballParticipantMetadata", setsWon: 1, sets: [{ pointsScored: 25 }] },
      { __typename: "VolleyballParticipantMetadata", setsWon: 0, sets: [{ pointsScored: 20 }] },
    ],
    [
      { volleyball: { setsWon: 1, sets: [{ pointsScored: 25 }] } },
      { volleyball: { setsWon: 0, sets: [{ pointsScored: 20 }] } },
    ],
  ],
];

describe("saving a score", () => {
  it.each(sports)(
    "%s: sends both sides once and closes the form without a message",
    async (sportType, metadata, [inputA, inputB]) => {
      const answer = holdAnswer();
      editScore({ sportType, participants: sides(metadata) });

      save();

      await waitFor(() =>
        screen.getAllByRole("button").forEach((button) => expect(button).toBeDisabled()),
      );
      await answer(worked);

      expect(await screen.findByRole("button", { name: "Edit Score" })).toBeInTheDocument();
      expect(updateScores).toHaveBeenCalledExactlyOnceWith("alice", [
        { id: "10", isTeam: true, metadata: inputA },
        { id: "11", isTeam: true, metadata: inputB },
      ]);
      expect(toast.add).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["a failure", failed],
    ["an input error", inputError],
  ])("keeps the scores after %s", async (_case, outcome) => {
    updateScores.mockResolvedValueOnce(outcome);
    editScore();
    fireEvent.change(screen.getByLabelText("Team Alpha"), { target: { value: "51" } });

    save();

    await waitFor(() =>
      expect(toast.add).toHaveBeenCalledExactlyOnceWith({ title: somethingWentWrong, type: "error" }),
    );
    expect(await screen.findByRole("button", { name: "Save Score" })).toBeEnabled();
    expect(screen.getByLabelText("Team Alpha")).toHaveValue(51);
    expect(screen.getByLabelText("Team Beta")).toHaveValue(38);
  });

  it("closes the form when the result is confirmed while editing", async () => {
    const { rerender } = editScore({ gameStatus: GameStatus.COMPLETE });

    rerender(block({ gameStatus: GameStatus.FINALIZED }));

    await waitFor(() => expect(screen.queryByRole("button", { name: "Save Score" })).toBeNull());
    expect(toast.add).toHaveBeenCalledExactlyOnceWith({ title: notSaved, type: "error" });
    await waitFor(() => expect(document.getElementById("game-status")).toHaveFocus());
  });

  it("keeps the scores when the game ends during a save that fails", async () => {
    const answer = holdAnswer();
    const { rerender } = editScore({ gameStatus: GameStatus.IN_PROGRESS });
    fireEvent.change(screen.getByLabelText("Team Alpha"), { target: { value: "51" } });
    save();
    await screen.findByRole("button", { name: "Saving…" });

    rerender(block({ gameStatus: GameStatus.COMPLETE }));
    await answer(failed);

    expect(await screen.findByRole("button", { name: "Save Score" })).toBeEnabled();
    expect(screen.getByLabelText("Team Alpha")).toHaveValue(51);
  });

  it.each<[string, Outcome, string[]]>([
    ["worked", worked, []],
    ["failed", failed, [somethingWentWrong, notSaved]],
  ])(
    "keeps the form open when the result is confirmed during a save, until it has %s",
    async (_case, outcome, messages) => {
      const answer = holdAnswer();
      const { rerender } = editScore({ gameStatus: GameStatus.COMPLETE });
      save();
      const saving = await screen.findByRole("button", { name: "Saving…" });

      rerender(block({ gameStatus: GameStatus.FINALIZED }));
      await act(() => new Promise((resolve) => requestAnimationFrame(resolve)));
      expect(saving).toBeInTheDocument();
      expect(toast.add).not.toHaveBeenCalled();

      await answer(outcome);
      await waitFor(() => expect(saving).not.toBeInTheDocument());
      expect(vi.mocked(toast.add).mock.calls.map(([{ title }]) => title)).toEqual(messages);
    },
  );
});
