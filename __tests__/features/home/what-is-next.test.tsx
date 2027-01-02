import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));

vi.mock("@/features/game/answers/answer-game", () => ({ answerGame: vi.fn() }));
vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "alice" }));
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/i18n/navigation", () => ({
  Link: (props: React.ComponentProps<"a">) => <a {...props} />,
  useRouter: () => ({ refresh }),
}));

import { answerGame } from "@/features/game/answers/answer-game";
import { NextGamesDocument, type NextGamesQuery } from "@/features/home/next-games.generated";
import type { WaitingScoreGameFragment } from "@/features/home/waiting-scores.generated";
import { WhatIsNext } from "@/features/home/what-is-next";
import { GameAnswer, GameKind, GameStatus, ScoreStep, SportType } from "@/graphql/enums.generated";
import { mockGameCard } from "../../../tests/fixtures/mock-data/game-cards";
import {
  belongsToGroup,
  belongsToSeason,
  mockTeam,
  pointsScore,
  startInNewYork,
} from "../../../tests/fixtures/mock-data/games";
import { answerableGame, hoursFromNow, viewer } from "../../helpers/answerable-game";
import { renderWithMessages } from "../../helpers/render-with-messages";

const teams = [
  mockTeam({ id: "1", name: "Reds" }),
  mockTeam({ id: "2", name: "Blues" }),
];
const ahead = startInNewYork(hoursFromNow(48));
const first = mockGameCard({ id: "first", ...ahead, viewerAthlete: viewer(GameAnswer.IN) });

type Cards = Parameters<typeof mockGameCard>[0][];

function lists(
  later: Cards = [],
  scores: WaitingScoreGameFragment[] = [],
  hasNextPage = false,
): NextGamesQuery {
  return {
    nextGames: {
      edges: [first, ...later.map((game) => mockGameCard({ ...ahead, ...game }))].map((node) => ({
        node,
      })),
    },
    waitingScores: { edges: scores.map((node) => ({ node })), pageInfo: { hasNextPage } },
  };
}

function show(data: NextGamesQuery) {
  return renderWithMessages(<WhatIsNext read={{ kind: "loaded", data }} />);
}

function answerWith(answer: GameAnswer) {
  vi.mocked(answerGame).mockResolvedValue({
    kind: "worked",
    data: {
      __typename: "AnswerGameResponse",
      game: answerableGame({ revision: 9, viewerAthlete: viewer(answer) }),
    },
  });
}

const nextGames = () => screen.getByRole("region", { name: "Next games" });
const laterGame = () => within(within(nextGames()).getByRole("listitem"));

beforeEach(() => vi.clearAllMocks());

it("asks for the games that expect the person, soonest first, and the scores that wait, newest first", () => {
  expect(NextGamesDocument).toContain(
    "nextGames:games(input:{expectsMe:true}sort:[{field:START_DATE direction:ASC}]first:3)",
  );
  expect(NextGamesDocument).toContain(
    "waitingScores:games(input:{resultWaitsForMe:true}sort:[{field:START_DATE direction:DESC}]first:3)",
  );
});

it("is not there when nothing is planned and no score waits", () => {
  const { container } = show({ ...lists(), nextGames: { edges: [] } });
  expect(container).toBeEmptyDOMElement();
});

it("says that it could not load, and reads the page again", () => {
  renderWithMessages(<WhatIsNext read={{ kind: "failed" }} />);

  expect(within(nextGames()).getByRole("alert")).toHaveTextContent("Something went wrong");
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));

  expect(refresh).toHaveBeenCalledOnce();
});

it.each([
  ["their heading when they come", lists(), "Next games"],
  ["the page's title when nothing is planned", { ...lists(), nextGames: { edges: [] } }, "Activity Feed"],
])("gives the focus of Try again to %s", async (_where, data, heading) => {
  const page = (read: Parameters<typeof WhatIsNext>[0]["read"]) => (
    <main id="main-content">
      <WhatIsNext read={read} />
      <h1>Activity Feed</h1>
    </main>
  );
  const { rerender } = renderWithMessages(page({ kind: "failed" }));
  screen.getByRole("button", { name: "Try again" }).focus();

  rerender(page({ kind: "loaded", data }));

  await waitFor(() => expect(screen.getByRole("heading", { name: heading })).toHaveFocus());
});

describe("the next games", () => {
  it("lead to all games of the person", () => {
    show(lists());
    expect(screen.getByRole("link", { name: "All my games" })).toHaveAttribute(
      "href",
      "/games?myGames=true",
    );
    expect(screen.queryByRole("region", { name: "Scores that wait for you" })).toBeNull();
  });

  const full = { places: 0, answers: { count: { in: 0 }, waitingCount: 1 } };

  it.each([
    ["In", { viewerAthlete: viewer(GameAnswer.IN) }],
    ["On the waiting list", { ...full, viewerAthlete: viewer(GameAnswer.WAITING, 1) }],
    ["Cancelled", { gameStatus: GameStatus.CANCELLED, viewerAthlete: viewer(null) }],
    ["Live", { gameStatus: GameStatus.IN_PROGRESS, viewerAthlete: viewer(null) }],
  ])("say %s on the line of a later game, without buttons", (word, game) => {
    show(lists([{ id: "later", ...belongsToGroup, ...game }]));

    const link = laterGame().getByRole("link", { name: new RegExp(`Tuesday Hoops ?${word}$`) });
    expect(link).toHaveAttribute("href", "/game/later");
    expect(laterGame().queryByRole("button")).toBeNull();
  });

  it.each([
    ["has not answered", belongsToGroup, "I'm in"],
    ["waits while a place is free", { viewerAthlete: viewer(GameAnswer.WAITING, 1) }, "I'm in"],
  ])("ask on the line of a later game somebody who %s", (_who, game, button) => {
    show(lists([{ id: "later", ...game }]));

    expect(laterGame().getByRole("group", { name: /Hoops|Basketball/ })).toBeInTheDocument();
    expect(laterGame().getByRole("button", { name: button })).toBeInTheDocument();
    expect(laterGame().getByRole("button", { name: "Can't make it" })).toBeInTheDocument();
  });

  it("ask nobody once the start of a later game has passed", () => {
    show(lists([{ id: "later", ...belongsToGroup, ...startInNewYork(hoursFromNow(-1)) }]));
    expect(laterGame().queryByRole("button")).toBeNull();
  });

  it.each([GameAnswer.IN, GameAnswer.OUT])(
    "are read again after the answer %s on a line, with the focus on their heading",
    async (answer) => {
      answerWith(answer);
      show(lists([{ id: "later", ...belongsToGroup }]));
      const button = laterGame().getByRole("button", {
        name: answer === GameAnswer.IN ? "I'm in" : "Can't make it",
      });
      button.focus();
      fireEvent.click(button);

      await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
      expect(screen.getByRole("heading", { name: "Next games" })).toHaveFocus();
    },
  );

  it("keep the focus on the buttons of the card, which stay after the answer I'm in", async () => {
    answerWith(GameAnswer.IN);
    const asked = { ...first, ...belongsToGroup, viewerAthlete: null };
    show({ ...lists(), nextGames: { edges: [{ node: asked }] } });
    const button = screen.getByRole("button", { name: "I'm in" });
    button.focus();
    fireEvent.click(button);

    await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
    expect(button).toHaveFocus();
  });

  it("give the focus to the page's title when the last of them leaves", async () => {
    answerWith(GameAnswer.OUT);
    const page = (data: NextGamesQuery) => (
      <main id="main-content">
        <WhatIsNext read={{ kind: "loaded", data }} />
        <h1>Activity Feed</h1>
      </main>
    );
    const { rerender } = renderWithMessages(page(lists()));
    const button = screen.getByRole("button", { name: "Can't make it" });
    button.focus();
    fireEvent.click(button);
    await waitFor(() => expect(refresh).toHaveBeenCalledOnce());

    rerender(page({ ...lists(), nextGames: { edges: [] } }));

    expect(screen.getByRole("heading", { name: "Activity Feed" })).toHaveFocus();
  });
});

describe("the scores that wait", () => {
  const game: WaitingScoreGameFragment = {
    id: "played",
    shareToken: null,
    gameStatus: GameStatus.SCHEDULED,
    sportType: SportType.BASKETBALL,
    kind: GameKind.REGULAR,
    viewerScoreStep: ScoreStep.SEND,
    startDate: "2031-03-05T00:00:00Z",
    localStart: "2031-03-04T19:00",
    startDay: null,
    startedAt: null,
    timeZone: "America/New_York",
    group: null,
    sides: teams,
  };
  const live = { kind: null, viewerScoreStep: ScoreStep.ENTER, gameStatus: GameStatus.IN_PROGRESS };
  const scored = teams.map((team) => ({ ...team, score: pointsScore(21) }));

  it.each([
    ["Send the score", "the person may send it", {}],
    ["Confirm the score", "it was sent to them", { viewerScoreStep: ScoreStep.CONFIRM }],
    ["Decide the score", "the teams disagree", { viewerScoreStep: ScoreStep.DECIDE }],
    ["Enter the score", "nobody has to confirm it", { viewerScoreStep: ScoreStep.ENTER }],
    ["Enter the score", "a live game has none yet", live],
    ["End Game", "a live game has its score", { ...live, sides: scored }],
    [
      "Enter the score",
      "a league's live game has a score that does not count yet",
      { ...live, kind: GameKind.REGULAR, sides: scored },
    ],
  ])("say %s when %s", (step, _when, overrides) => {
    show(lists([], [{ ...game, ...overrides }]));

    const scores = screen.getByRole("region", { name: "Scores that wait for you" });
    const link = within(scores).getByRole("link");
    expect(link).toHaveAttribute("href", "/game/played");
    expect(link.textContent?.replace(/\s/g, " ")).toMatch(
      new RegExp(`^Reds – BluesTue, Mar 4 · 7:00 PM.*${step}$`),
    );
  });

  it.each([
    ["the group", { group: { name: "Tuesday Hoops" } }, /^Tuesday Hoops/],
    ["the sport without two named sides", { sides: [teams[0]] }, /^Basketball/],
  ])("name a game by %s", (_what, overrides, name) => {
    show(lists([], [{ ...game, ...overrides }]));
    expect(screen.getByRole("link", { name })).toBeInTheDocument();
  });

  it("lead to all of them only when there are more than are shown", () => {
    const three = ["1", "2", "3"].map((id) => ({ ...game, id }));
    const { rerender } = show(lists([], three));
    expect(screen.queryByRole("link", { name: "Show all" })).toBeNull();

    rerender(<WhatIsNext read={{ kind: "loaded", data: lists([], three, true) }} />);

    expect(screen.getByRole("link", { name: "Show all" })).toHaveAttribute(
      "href",
      "/games?myGames=true&myGamesFilter=scoreWaits",
    );
  });

  it("stand alone for somebody with no game ahead", () => {
    show({ ...lists([], [game]), nextGames: { edges: [] } });
    expect(screen.getAllByRole("region")).toHaveLength(1);
  });
});

it("names the two teams of a later league game", () => {
  show(
    lists([{ id: "later", ...belongsToSeason, kind: GameKind.REGULAR, sides: teams, viewerAthlete: viewer(null) }]),
  );
  expect(laterGame().getByRole("link", { name: /Reds – Blues/ })).toBeInTheDocument();
});
