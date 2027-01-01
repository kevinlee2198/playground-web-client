import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithMessages } from "../../helpers/render-with-messages";

vi.mock("@/features/game-page/reads/read-game-changes", () => ({ readGameChanges: vi.fn() }));

import { GameChanges } from "@/features/game-page/game-changes";
import { readGameChanges } from "@/features/game-page/reads/read-game-changes";
import { GameChangeKind, ParticipationType } from "@/graphql/enums.generated";
import { type MockChange, mockChange } from "../../../tests/fixtures/mock-data/game-changes";
import { mockGame, mockTeam } from "../../../tests/fixtures/mock-data/games";

const game = mockGame({
  id: "42",
  revision: 1,
  sides: [mockTeam({ id: "reds", name: "Reds" }), mockTeam({ id: "blues", name: "Blues" })],
});

const pageOf = (changes: MockChange[], endCursor: string | null = null) => ({
  kind: "loaded" as const,
  data: {
    edges: changes.map((node) => ({ node })),
    pageInfo: { hasNextPage: endCursor !== null, endCursor },
  },
});

function open(shownGame = game) {
  const shown = renderWithMessages(<GameChanges game={shownGame} />);
  fireEvent.click(screen.getByRole("button", { name: "Changes" }));
  return shown;
}

const list = async () => within(await screen.findByRole("dialog", { name: "Changes" }));

async function lineOf(change: Partial<MockChange>) {
  vi.mocked(readGameChanges).mockResolvedValue(pageOf([mockChange(change)]));
  open();
  const entry = await (await list()).findByRole("listitem");
  return entry.querySelector("p")?.textContent;
}

beforeEach(() => {
  vi.mocked(readGameChanges).mockReset();
});

describe("one line for each action", () => {
  const score = { scoreAfter: [21, 18] };
  const corrected = { scoreBefore: [21, 18], scoreAfter: [21, 19] };
  const reds = { winnerSide: { id: "reds" } };

  it.each<[GameChangeKind, Partial<MockChange>, string, string]>([
    [GameChangeKind.RESULT_SENT, score, "Ann sent 21–18", "Sent: 21–18"],
    [
      GameChangeKind.RESULT_SENT,
      corrected,
      "Ann sent 21–19 (before 21–18)",
      "Sent: 21–19 (before 21–18)",
    ],
    [
      GameChangeKind.RESULT_OBJECTED,
      { scoreBefore: [21, 18] },
      "Ann said it's wrong",
      "The score was called wrong",
    ],
    [
      GameChangeKind.RESULT_TAKEN_BACK,
      { scoreBefore: [21, 18] },
      "Ann took the score back",
      "The score was taken back",
    ],
    [
      GameChangeKind.RESULT_CONFIRMED,
      score,
      "Ann confirmed 21–18",
      "Confirmed. Nobody objected for 7 days.",
    ],
    [
      GameChangeKind.RESULT_REOPENED,
      { scoreBefore: [21, 18] },
      "Ann reopened the result",
      "The result was reopened",
    ],
    [GameChangeKind.SCORE_SET, score, "Ann set 21–18", "Set: 21–18"],
    [
      GameChangeKind.SCORE_SET,
      corrected,
      "Ann set 21–19 (before 21–18)",
      "Set: 21–19 (before 21–18)",
    ],
    [GameChangeKind.WINNER_STATED, reds, "Ann said Reds won", "Reds won"],
    [
      GameChangeKind.WINNER_STATED,
      { scoreBefore: [21, 18] },
      "Ann said nobody counted (before 21–18)",
      "Nobody counted (before 21–18)",
    ],
    [GameChangeKind.GAME_FORFEITED, reds, "Forfeit: Reds win, by Ann", "Forfeit: Reds win"],
    [GameChangeKind.GAME_FORFEITED, {}, "Forfeit, by Ann", "Forfeit"],
    [
      GameChangeKind.KIND_CHANGED,
      {},
      "Ann changed what kind of game this is",
      "The kind of game was changed",
    ],
    [
      "LINE_UP_CHANGED" as GameChangeKind,
      {},
      "Ann changed something",
      "Something was changed",
    ],
  ])("%s %o", async (action, overrides, bySomebody, byNobody) => {
    const change = { action, scoreAfter: null, ...overrides };
    expect(await lineOf({ ...change, by: { name: "Ann" } })).toBe(bySomebody);
    cleanup();
    expect(await lineOf({ ...change, by: { name: null } })).toBe(
      bySomebody.replace("Ann", "Athlete"),
    );
    cleanup();
    expect(await lineOf({ ...change, by: null })).toBe(byNobody);
  });

  it("names no score before when it is the same one, as when a score typed during the game is sent", async () => {
    expect(await lineOf({ scoreBefore: [21, 18], scoreAfter: [21, 18] })).toBe("Ann sent 21–18");
  });

  it("says that one person wins by forfeit in a game of singles", async () => {
    const change = mockChange({
      action: GameChangeKind.GAME_FORFEITED,
      winnerSide: { id: "reds" },
      scoreAfter: null,
    });
    vi.mocked(readGameChanges).mockResolvedValue(pageOf([change]));
    open({ ...game, participationType: ParticipationType.INDIVIDUAL });
    expect(await (await list()).findByText(/Forfeit: Reds wins, by/)).toBeInTheDocument();
  });

  it.each([null, [21, null]])("prints no numbers for the score %o", async (scoreAfter) => {
    expect(await lineOf({ scoreAfter })).toBe("Ann sent a score");
  });
});

it("says when, in the reader's own time, and what was written", async () => {
  vi.mocked(readGameChanges).mockResolvedValue(
    pageOf([
      mockChange({ id: "2", changedAt: "2026-12-30T03:05:00Z", note: "It was 21–19.\nAsk Ben." }),
      mockChange({ id: "1" }),
    ]),
  );
  open();
  const [withNote, withoutNote] = await (await list()).findAllByRole("listitem");

  expect(within(withNote).getByText("Dec 29, 2026, 10:05 PM")).toHaveAttribute(
    "datetime",
    "2026-12-30T03:05:00Z",
  );
  expect(within(withNote).getByRole("blockquote")).toHaveTextContent("It was 21–19. Ask Ben.");
  expect(within(withoutNote).queryByRole("blockquote")).toBeNull();
});

describe("the list", () => {
  it("reads nothing until it is opened", () => {
    renderWithMessages(<GameChanges game={game} />);
    expect(readGameChanges).not.toHaveBeenCalled();
  });

  it("says that nothing is here", async () => {
    vi.mocked(readGameChanges).mockResolvedValue(pageOf([]));
    open();
    expect(await (await list()).findByText("Nothing here yet.")).toBeInTheDocument();
  });

  it("offers Retry when it could not be read", async () => {
    vi.mocked(readGameChanges)
      .mockResolvedValueOnce({ kind: "failed" })
      .mockResolvedValue(pageOf([mockChange()]));
    open();
    const shown = await list();
    expect(await shown.findByText("Something went wrong")).toBeInTheDocument();
    fireEvent.click(shown.getByRole("button", { name: "Try again" }));

    expect(await shown.findByText(/sent 21–18/)).toBeInTheDocument();
    expect(shown.queryByText("Something went wrong")).toBeNull();
  });

  it("adds the next page below", async () => {
    vi.mocked(readGameChanges)
      .mockResolvedValueOnce(pageOf([mockChange({ id: "2" })], "cursor-2"))
      .mockResolvedValue(pageOf([mockChange({ id: "1", by: { name: "Ben" } })]));
    open();
    const shown = await list();
    fireEvent.click(await shown.findByRole("button", { name: "Load More" }));

    expect(await shown.findByText("Ben")).toBeInTheDocument();
    expect(shown.getAllByRole("listitem")).toHaveLength(2);
    expect(shown.queryByRole("button", { name: "Load More" })).toBeNull();
    expect(readGameChanges).toHaveBeenLastCalledWith({ gameId: "42", after: "cursor-2" });
  });

  it("is read again when the game changes while it is open", async () => {
    vi.mocked(readGameChanges).mockResolvedValue(pageOf([mockChange()]));
    const { rerender } = open();
    await (await list()).findByRole("listitem");
    rerender(<GameChanges game={{ ...game, revision: 2 }} />);
    await waitFor(() => expect(readGameChanges).toHaveBeenCalledTimes(2));
  });
});
