import { createTranslator } from "next-intl";
import { expect, it } from "vitest";
import { resultSentence, statusWords } from "@/features/game/score/result-words";
import { GameResultState, GameStatus, ParticipationType } from "@/graphql/enums.generated";
import { getMessageFallback } from "@/i18n/message-fallback";
import messages from "../../../../messages/en.json";
import { mockResult, pointsScore } from "../../../../tests/fixtures/mock-data/games";
import { teamSides } from "../../../helpers/team-sides";

const t = createTranslator({ locale: "en", messages, getMessageFallback });

const scored = teamSides(pointsScore(45), pointsScore(38));
const noScore = teamSides(null, null);
const final = mockResult();
const notConfirmed = mockResult({ state: GameResultState.NOT_CONFIRMED });
const forfeit = mockResult({ state: GameResultState.FORFEIT, isStated: true });
const spokenFinal = "Game finished, final score";

it.each([
  ["planned", GameStatus.SCHEDULED, null, noScore, "Upcoming", "Game not yet started"],
  ["live", GameStatus.IN_PROGRESS, null, scored, "Live", "Game in progress"],
  ["cancelled", GameStatus.CANCELLED, null, noScore, "Cancelled", "Game cancelled"],
  ["friendly and over", GameStatus.COMPLETE, final, scored, "Final", spokenFinal],
  ["friendly and over without a score", GameStatus.COMPLETE, final, noScore, "Final", spokenFinal],
  ["league, without a score", GameStatus.COMPLETE, notConfirmed, noScore, "No score yet", undefined],
  [
    "league, with one team's score only",
    GameStatus.COMPLETE,
    notConfirmed,
    teamSides(pointsScore(45), null),
    "No score yet",
    undefined,
  ],
  [
    "league, with a score nobody confirmed",
    GameStatus.COMPLETE,
    notConfirmed,
    scored,
    "Not confirmed yet",
    undefined,
  ],
  ["a forfeit", GameStatus.COMPLETE, forfeit, noScore, "Forfeit", undefined],
  ["in a status it does not know", "POSTPONED" as GameStatus, null, noScore, "", undefined],
])("a game that is %s", (_what, gameStatus, result, sides, word, spoken) => {
  expect(statusWords({ gameStatus, result, winnerSide: null, sides }, t)).toEqual({ word, spoken });
});

const { INDIVIDUAL, TEAM } = ParticipationType;

it.each([
  ["one team forfeited", forfeit, TEAM, "Reds", "Reds win."],
  ["one person forfeited", forfeit, INDIVIDUAL, "Sam", "Sam wins."],
  ["both teams forfeited", forfeit, TEAM, null, "Both teams lose."],
  ["a winner was stated", mockResult({ isStated: true }), TEAM, "Reds", "Reds won. Nobody counted."],
  ["nobody said who won", final, TEAM, null, null],
  ["the score says who won", final, TEAM, "Reds", null],
  ["the game is not over", null, TEAM, null, null],
])("when %s", (_what, result, participationType, winner, sentence) => {
  expect(resultSentence({ result, participationType }, winner, t)).toBe(sentence);
});
