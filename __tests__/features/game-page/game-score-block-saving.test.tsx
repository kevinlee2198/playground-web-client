import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";

vi.mock("@/features/game-page/score-actions", () => ({
  confirmGameResult: vi.fn(),
  disputeGameResult: vi.fn(),
  recordGameWithoutScore: vi.fn(),
  reopenGameResult: vi.fn(),
  reportGameResult: vi.fn(),
  saveGameScore: vi.fn(),
  withdrawGameResult: vi.fn(),
}));
vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "alice" }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn() } }));

import { saveGameScore } from "@/features/game-page/score-actions";
import { GameScoreBlock } from "@/features/game-page/game-score-block";
import type { GameDetailFragment } from "@/features/game/game-detail.generated";
import { toast } from "@/components/ui/toast";
import { GameKind, GameStatus } from "@/graphql/enums.generated";
import { mockResult } from "../../../tests/fixtures/mock-data/games";
import { basketballGameDetail } from "../../helpers/basketball-game-detail";
import { renderWithMessages } from "../../helpers/render-with-messages";

type Outcome = Awaited<ReturnType<typeof saveGameScore>>;

const worked: Outcome = {
  kind: "worked",
  data: { __typename: "SaveGameScoreResponse" },
};
const failed: Outcome = { kind: "failed" };

const refused: Outcome = {
  kind: "refused",
  error: { __typename: "RefusedError", reference: "reference-1" },
};

const somethingWentWrong = "Something went wrong. Try again.";
const notSaved = "The result is final now. Your edits were not saved.";

const confirmed: Partial<GameDetailFragment> = {
  gameStatus: GameStatus.COMPLETE,
  kind: GameKind.REGULAR,
  result: mockResult(),
  canEnterResult: false,
};

const saveScore = vi.mocked(saveGameScore);

beforeEach(() => {
  saveScore.mockReset();
  vi.mocked(toast.add).mockReset();
});

function block(overrides: Partial<GameDetailFragment> = {}) {
  return (
    <GameScoreBlock
      game={basketballGameDetail({ canEnterResult: true, ...overrides })}
      statusPill={<span id="game-status" tabIndex={-1} />}
    />
  );
}

function editScore(overrides?: Partial<GameDetailFragment>) {
  const view = renderWithMessages(block(overrides));
  fireEvent.click(screen.getByRole("button", { name: /^Change (Score|Result)$/ }));
  return view;
}

function save() {
  fireEvent.click(screen.getByRole("button", { name: "Save Score" }));
}

function holdAnswer() {
  const answer = Promise.withResolvers<Outcome>();
  saveScore.mockReturnValueOnce(answer.promise);
  onTestFinished(() => answer.resolve(failed));
  return (outcome: Outcome) => act(async () => answer.resolve(outcome));
}

describe("saving a score", () => {
  it("closes the form when the result is confirmed while editing", async () => {
    const { rerender } = editScore({ gameStatus: GameStatus.COMPLETE });

    rerender(block(confirmed));

    await waitFor(() => expect(screen.queryByRole("button", { name: "Save Score" })).toBeNull());
    await waitFor(() =>
      expect(toast.add).toHaveBeenCalledExactlyOnceWith({ title: notSaved, type: "error" }),
    );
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

      rerender(block(confirmed));
      await act(() => new Promise((resolve) => requestAnimationFrame(resolve)));
      expect(saving).toBeInTheDocument();
      expect(toast.add).not.toHaveBeenCalled();

      await answer(outcome);
      await waitFor(() => expect(saving).not.toBeInTheDocument());
      expect(vi.mocked(toast.add).mock.calls.map(([{ title }]) => title)).toEqual(messages);
    },
  );

  it.each<[string, Partial<GameDetailFragment>]>([
    ["may no longer enter the result", { canEnterResult: false }],
    ["may still enter it", {}],
    ["finds the result confirmed", confirmed],
  ])("closes the form with one sentence when a save is refused and the person %s", async (_case, latest) => {
    const answer = holdAnswer();
    const { rerender } = editScore();
    save();
    const saving = await screen.findByRole("button", { name: "Saving…" });

    rerender(block(latest));
    await answer(refused);

    await waitFor(() => expect(saving).not.toBeInTheDocument());
    await act(() => new Promise((resolve) => requestAnimationFrame(resolve)));
    expect(toast.add).toHaveBeenCalledExactlyOnceWith({
      title: "That's no longer possible. This page now shows the latest.",
      type: "error",
    });
  });
});
