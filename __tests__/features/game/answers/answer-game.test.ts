import { expect, it, vi } from "vitest";

vi.mock("@/lib/graphql/access-token", () => import("../../../helpers/accepted-token"));
vi.mock("@/lib/env", () => ({ env: { API_SERVER_URL: "http://backend" } }));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));

import { answerGame } from "@/features/game/answers/answer-game";
import { AnswerGameDocument } from "@/features/game/answers/answer-game.generated";
import { GameAnswer } from "@/graphql/enums.generated";
import { answerableGame } from "../../../helpers/answerable-game";
import { describeChange, stubBackend } from "../../../helpers/game-action";

stubBackend();

const input = { gameId: "1", answer: GameAnswer.IN, sideId: "7" };

describeChange("answerGame", {
  call: (owner) => answerGame(owner, input),
  document: AnswerGameDocument,
  answer: { answerGame: { __typename: "AnswerGameResponse", game: answerableGame() } },
  input,
  refreshes: false,
});

it("asks for the number of people who have not answered, which a group's date shows", () => {
  expect(AnswerGameDocument).toContain("answers{count{notAnswered}}");
});
