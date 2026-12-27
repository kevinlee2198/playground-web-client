import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";

vi.mock("@/app/[locale]/game/score-actions", () => ({ saveGameScore: vi.fn() }));
vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "alice" }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn() } }));

import { saveGameScore } from "@/app/[locale]/game/score-actions";
import type { GameDetailFragment } from "@/components/game/live/game-detail-client.generated";
import { ScoreForm } from "@/components/game/scoreboard/score-form";
import { toast } from "@/components/ui/toast";
import { GameStatus } from "@/graphql/enums.generated";
import type { SideScoreFragment } from "@/graphql/game.generated";
import { useChange } from "@/hooks/use-change";
import {
  mockTeam,
  pointsScore,
  setsScore,
  tennisScore,
} from "../../../../tests/fixtures/mock-data/games";
import { basketballGameDetail } from "../../../helpers/basketball-game-detail";
import { renderWithMessages } from "../../../helpers/render-with-messages";

type Outcome = Awaited<ReturnType<typeof saveGameScore>>;

const worked: Outcome = { kind: "worked", data: { __typename: "SaveGameScoreResponse" } };
const failed: Outcome = { kind: "failed" };
const inputError: Outcome = {
  kind: "refused",
  error: { __typename: "InputError", reference: "reference-1" },
};

const saveScore = vi.mocked(saveGameScore);
const onClose = vi.fn();

beforeEach(() => {
  saveScore.mockReset();
  onClose.mockReset();
  vi.mocked(toast.add).mockReset();
});

function Form({
  scores: [scoreA, scoreB],
  game,
}: {
  scores: [SideScoreFragment | null, SideScoreFragment | null];
  game?: Partial<GameDetailFragment>;
}) {
  return (
    <ScoreForm
      game={basketballGameDetail(game)}
      participantA={mockTeam({ id: "10", name: "Team Alpha", score: scoreA })}
      participantB={mockTeam({ id: "11", name: "Team Beta", score: scoreB })}
      change={useChange()}
      onClose={onClose}
    />
  );
}

function number(name: string) {
  return screen.getByRole("spinbutton", { name });
}

function type(name: string, value: string) {
  fireEvent.change(number(name), { target: { value } });
}

function press(name: string) {
  fireEvent.click(screen.getByRole("button", { name }));
}

const tennisGame = (tennisBestOf: number | null): Partial<GameDetailFragment> => ({
  sportType: "TENNIS",
  metadata: {
    __typename: "TennisGameMetadata",
    tennisFormat: "SINGLES",
    tennisBestOf,
    tiebreakFinalSet: true,
  },
});

const pickleballGame = (pickleballBestOf: number | null): Partial<GameDetailFragment> => ({
  sportType: "PICKLEBALL",
  metadata: {
    __typename: "PickleballGameMetadata",
    pickleballFormat: "SINGLES",
    pickleballBestOf,
    pointsPerGame: null,
    winByTwo: null,
    scoringType: null,
  },
});

const volleyballGame = (volleyballBestOf: number | null): Partial<GameDetailFragment> => ({
  sportType: "VOLLEYBALL",
  metadata: {
    __typename: "VolleyballGameMetadata",
    volleyballFormat: "INDOOR",
    volleyballBestOf,
    pointsPerSet: null,
    pointsPerFinalSet: null,
    winByTwo: null,
  },
});

describe("ScoreForm", () => {
  it("sends both sides once for the page's person, and closes without a message", async () => {
    const answer = Promise.withResolvers<Outcome>();
    saveScore.mockReturnValueOnce(answer.promise);
    onTestFinished(() => answer.resolve(failed));
    renderWithMessages(<Form scores={[pointsScore(45), pointsScore(38)]} />);
    type("Team Alpha", "51");

    press("Save Score");
    const saving = await screen.findByRole("button", { name: "Saving…" });
    expect(saving).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
    expect(number("Team Alpha")).toHaveAttribute("readonly");
    await act(async () => {
      fireEvent.submit(saving);
    });
    await act(async () => answer.resolve(worked));

    expect(onClose).toHaveBeenCalledOnce();
    expect(saveScore).toHaveBeenCalledExactlyOnceWith("alice", {
      gameId: "1",
      sides: [
        { participantId: "10", score: { points: 51 } },
        { participantId: "11", score: { points: 38 } },
      ],
    });
    expect(toast.add).not.toHaveBeenCalled();
  });

  it("keeps the scores after a failure", async () => {
    saveScore.mockResolvedValueOnce(failed);
    renderWithMessages(<Form scores={[pointsScore(45), pointsScore(38)]} />);
    type("Team Alpha", "51");

    press("Save Score");

    await waitFor(() =>
      expect(toast.add).toHaveBeenCalledExactlyOnceWith({
        title: "Something went wrong. Try again.",
        type: "error",
      }),
    );
    expect(await screen.findByRole("button", { name: "Save Score" })).toBeEnabled();
    expect(number("Team Alpha")).toHaveValue(51);
    expect(number("Team Beta")).toHaveValue(38);
    expect(onClose).not.toHaveBeenCalled();
  });

  it("asks to check a score the server cannot use, keeps it, and can save again", async () => {
    saveScore.mockResolvedValueOnce(inputError).mockResolvedValueOnce(worked);
    renderWithMessages(<Form scores={[pointsScore(45), pointsScore(38)]} />);
    type("Team Alpha", "38");

    press("Save Score");

    expect(await screen.findByRole("alert")).toHaveTextContent(/^Check the score\.$/);
    expect(number("Team Alpha")).toHaveValue(38);
    expect(toast.add).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.click(await screen.findByRole("button", { name: "Save Score" }));
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(saveScore).toHaveBeenCalledTimes(2);
  });

  it("says once what to fix, sends nothing, and takes the sentence away with the next number", async () => {
    renderWithMessages(<Form scores={[pointsScore(45), pointsScore(38)]} />);
    type("Team Alpha", "");
    type("Team Beta", "");

    press("Save Score");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /^Enter a whole number from 0 to 999\.$/,
    );
    expect(saveScore).not.toHaveBeenCalled();

    type("Team Alpha", "3");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("starts a score at 0 during the game, and leaves it empty after the game", async () => {
    const { rerender } = renderWithMessages(<Form scores={[null, null]} />);
    expect(number("Team Alpha")).toHaveValue(0);
    expect(number("Team Beta")).toHaveValue(0);

    rerender(<Form scores={[null, null]} game={{ gameStatus: GameStatus.COMPLETE }} />);
    expect(number("Team Alpha")).toHaveValue(null);
    expect(number("Team Beta")).toHaveValue(null);
    press("Save Score");

    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(saveScore).not.toHaveBeenCalled();
  });

  it.each([
    ["Game", pickleballGame(3), GameStatus.IN_PROGRESS, 0],
    ["Game", pickleballGame(3), GameStatus.COMPLETE, null],
    ["Set", tennisGame(3), GameStatus.IN_PROGRESS, 0],
    ["Set", tennisGame(3), GameStatus.COMPLETE, null],
  ])("opens with %s 1 and adds another, %#", (unit, game, gameStatus, start) => {
    renderWithMessages(<Form scores={[null, null]} game={{ ...game, gameStatus }} />);

    press(`Add ${unit}`);

    for (const set of [`${unit} 1`, `${unit} 2`]) {
      expect(number(`Team Alpha, ${set}`)).toHaveValue(start);
      expect(number(`Team Beta, ${set}`)).toHaveValue(start);
    }
  });

  it.each<[string, Partial<GameDetailFragment>, SideScoreFragment, string, string]>([
    ["sets", pickleballGame(3), setsScore(0, [11]), "Team Alpha, Game 1", "999"],
    ["tennis", tennisGame(3), tennisScore(0, [6]), "Team Alpha, Set 1", "99"],
  ])("an emptied number must be filled in %s", async (_kind, game, score, label, max) => {
    renderWithMessages(<Form scores={[score, score]} game={game} />);

    type(label, "");
    expect(number(label)).toHaveValue(null);
    press("Save Score");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      `Enter a whole number from 0 to ${max}.`,
    );
    expect(saveScore).not.toHaveBeenCalled();
  });

  it("a live event keeps typed numbers", () => {
    const { rerender } = renderWithMessages(<Form scores={[pointsScore(45), pointsScore(38)]} />);
    type("Team Alpha", "51");

    rerender(<Form scores={[pointsScore(47), pointsScore(40)]} />);

    expect(number("Team Alpha")).toHaveValue(51);
    expect(number("Team Beta")).toHaveValue(38);
  });

  it("a live event brings its score into a form nobody typed in", () => {
    const { rerender } = renderWithMessages(<Form scores={[pointsScore(45), pointsScore(38)]} />);
    fireEvent.blur(number("Team Alpha"));

    rerender(<Form scores={[pointsScore(47), pointsScore(40)]} />);

    expect(number("Team Alpha")).toHaveValue(47);
    expect(number("Team Beta")).toHaveValue(40);
  });

  it("adds and removes games, and sends those that are left", async () => {
    saveScore.mockResolvedValueOnce(worked);
    renderWithMessages(
      <Form scores={[setsScore(1, [11, 4]), setsScore(1, [7, 11])]} game={pickleballGame(3)} />,
    );

    press("Remove Game 1");
    press("Add Game");
    type("Team Alpha, Game 2", "11");
    type("Team Beta, Game 2", "9");
    press("Save Score");

    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(saveScore.mock.calls[0][1].sides.map(({ score }) => score)).toEqual([
      { sets: [{ points: 4 }, { points: 11 }] },
      { sets: [{ points: 11 }, { points: 9 }] },
    ]);
  });

  it("asks for the tiebreak of the side that lost a 7–6 set, and of no other", async () => {
    saveScore.mockResolvedValueOnce(worked);
    renderWithMessages(<Form scores={[null, null]} game={tennisGame(3)} />);
    const tiebreaks = () => screen.queryAllByRole("spinbutton", { name: /tiebreak points/ });

    type("Team Alpha, Set 1", "6");
    expect(tiebreaks()).toEqual([]);
    type("Team Beta, Set 1", "7");
    expect(tiebreaks()).toEqual([number("Team Alpha, tiebreak points, Set 1")]);
    type("Team Alpha, Set 1", "7");
    type("Team Beta, Set 1", "6");
    expect(tiebreaks()).toEqual([number("Team Beta, tiebreak points, Set 1")]);
    type("Team Beta, tiebreak points, Set 1", "4");
    press("Save Score");

    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(saveScore.mock.calls[0][1].sides.map(({ score }) => score)).toEqual([
      { tennisSets: [{ games: 7, tiebreakPoints: null }] },
      { tennisSets: [{ games: 6, tiebreakPoints: 4 }] },
    ]);
  });

  it("refuses a tiebreak that the browser cannot read as a number", async () => {
    renderWithMessages(
      <Form scores={[tennisScore(1, [7]), tennisScore(0, [[6, 4]])]} game={tennisGame(3)} />,
    );
    const tiebreak = number("Team Beta, tiebreak points, Set 1");
    Object.defineProperty(tiebreak, "validity", { value: { badInput: true } });
    fireEvent.change(tiebreak, { target: { value: "" } });

    press("Save Score");

    await waitFor(() =>
      expect(tiebreak).toHaveAccessibleDescription("Enter a whole number from 0 to 99."),
    );
    expect(saveScore).not.toHaveBeenCalled();
  });

  it("marks every wrong number, and says in its own set what to enter", async () => {
    renderWithMessages(
      <Form
        scores={[tennisScore(2, [6, 6, 7]), tennisScore(0, [3, 4, 6])]}
        game={tennisGame(3)}
      />,
    );
    type("Team Beta, Set 1", "100");
    type("Team Beta, tiebreak points, Set 3", "100");

    press("Save Score");

    const sentence = "Enter a whole number from 0 to 99.";
    await waitFor(() =>
      expect(number("Team Beta, Set 1")).toHaveAccessibleDescription(sentence),
    );
    expect(number("Team Beta, tiebreak points, Set 3")).toHaveAccessibleDescription(sentence);
    const invalid = screen
      .getAllByRole("spinbutton")
      .filter((input) => input.getAttribute("aria-invalid") === "true");
    expect(invalid).toEqual([
      number("Team Beta, Set 1"),
      number("Team Beta, tiebreak points, Set 3"),
    ]);
    expect(within(screen.getByRole("group", { name: "Set 1" })).getByRole("alert")).toBeVisible();
    expect(within(screen.getByRole("group", { name: "Set 2" })).queryByRole("alert")).toBeNull();
  });

  const sets = (count: number) => setsScore(0, Array<number>(count).fill(9));
  const tennisSets = (count: number) => tennisScore(0, Array<number>(count).fill(3));

  it.each<[string, Partial<GameDetailFragment>, SideScoreFragment, SideScoreFragment, number]>([
    ["tennis without best of", tennisGame(null), tennisSets(2), tennisSets(2), 25],
    ["tennis best of 5", tennisGame(5), tennisSets(2), tennisSets(2), 5],
    ["more tennis sets of one side saved", tennisGame(3), tennisSets(2), tennisSets(5), 5],
    ["pickleball without best of", pickleballGame(null), sets(2), sets(2), 25],
    ["pickleball best of 5", pickleballGame(5), sets(2), sets(2), 5],
    ["volleyball without best of", volleyballGame(null), sets(2), sets(2), 25],
    ["volleyball best of 3", volleyballGame(3), sets(2), sets(2), 3],
  ])("offers no more sets than the game can have: %s", (_case, game, scoreA, scoreB, limit) => {
    renderWithMessages(<Form scores={[scoreA, scoreB]} game={game} />);
    const add = () => screen.queryByRole("button", { name: /^Add/ });
    const cards = () => screen.getAllByRole("group", { name: /^(Set|Game) \d+$/ });

    fireEvent.click(screen.getAllByRole("button", { name: /^Remove/ })[0]);
    for (let button = add(); button && cards().length < 30; button = add()) fireEvent.click(button);

    expect(cards()).toHaveLength(limit);
  });

  it("moves the focus to the first wrong number", async () => {
    renderWithMessages(
      <Form scores={[setsScore(1, [11, 4]), setsScore(1, [7, 11])]} game={pickleballGame(3)} />,
    );
    type("Team Beta, Game 1", "-1");
    type("Team Alpha, Game 2", "");

    press("Save Score");

    await waitFor(() => expect(number("Team Beta, Game 1")).toHaveFocus());
    expect(saveScore).not.toHaveBeenCalled();
  });

  it("the wheel scrolls the page and leaves the number", () => {
    renderWithMessages(<Form scores={[pointsScore(45), pointsScore(38)]} />);
    const teamBeta = number("Team Beta");
    act(() => teamBeta.focus());
    expect(teamBeta).toHaveFocus();

    fireEvent.wheel(teamBeta);

    expect(teamBeta).not.toHaveFocus();
  });

  it("moves the focus to the added set, and after removing to the one before it", () => {
    renderWithMessages(
      <Form scores={[setsScore(1, [11, 4]), setsScore(1, [7, 11])]} game={pickleballGame(3)} />,
    );

    press("Add Game");
    expect(number("Team Alpha, Game 3")).toHaveFocus();

    press("Remove Game 2");
    expect(number("Team Alpha, Game 1")).toHaveFocus();
    expect(number("Team Alpha, Game 1")).toHaveValue(11);

    press("Remove Game 1");
    expect(number("Team Alpha, Game 1")).toHaveFocus();
    expect(number("Team Alpha, Game 1")).toHaveValue(0);
    expect(screen.queryByRole("button", { name: /^Remove/ })).toBeNull();
  });
});
