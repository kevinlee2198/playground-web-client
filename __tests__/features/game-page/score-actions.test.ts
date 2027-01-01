import { vi } from "vitest";

vi.mock("@/lib/graphql/access-token", () => import("../../helpers/accepted-token"));
vi.mock("@/lib/env", () => ({ env: { API_SERVER_URL: "http://backend" } }));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));

import {
  ConfirmGameResultDocument,
  DisputeGameResultDocument,
  ForfeitGameDocument,
  RecordGameWithoutScoreDocument,
  ReopenGameResultDocument,
  ReportGameResultDocument,
  SaveGameScoreDocument,
  WithdrawGameResultDocument,
} from "@/features/game-page/game-score.generated";
import {
  confirmGameResult,
  disputeGameResult,
  forfeitGame,
  recordGameWithoutScore,
  reopenGameResult,
  reportGameResult,
  saveGameScore,
  withdrawGameResult,
} from "@/features/game-page/score-actions";
import { describeChange, stubBackend } from "../../helpers/game-action";

stubBackend();

const input = {
  gameId: "1",
  sides: [
    { sideId: "10", score: { points: 45 } },
    { sideId: "11", score: { points: 38 } },
  ],
};

describeChange("saveGameScore", {
  call: (owner) => saveGameScore(owner, input),
  document: SaveGameScoreDocument,
  answer: { saveGameScore: { __typename: "SaveGameScoreResponse" } },
  input,
  checksInput: true,
});

const sentTotals = {
  gameId: "1",
  totals: [
    { sideId: "10", total: 21 },
    { sideId: "11", total: 18 },
  ],
};

describeChange("reportGameResult", {
  call: (owner) => reportGameResult(owner, sentTotals),
  document: ReportGameResultDocument,
  answer: { reportGameResult: { __typename: "ReportGameResultResponse" } },
  input: sentTotals,
  checksInput: true,
});

describeChange("confirmGameResult", {
  call: (owner) => confirmGameResult(owner, sentTotals),
  document: ConfirmGameResultDocument,
  answer: { confirmGameResult: { __typename: "ConfirmGameResultResponse" } },
  input: sentTotals,
});

const objection = { gameId: "1", note: "We had 22" };

describeChange("disputeGameResult", {
  call: (owner) => disputeGameResult(owner, objection),
  document: DisputeGameResultDocument,
  answer: { disputeGameResult: { __typename: "DisputeGameResultResponse" } },
  input: objection,
});

describeChange("withdrawGameResult", {
  call: (owner) => withdrawGameResult(owner, "1"),
  document: WithdrawGameResultDocument,
  answer: { withdrawGameResult: { __typename: "WithdrawGameResultResponse" } },
  input: { gameId: "1" },
});

const reopening = { gameId: "1", reason: "Wrong game" };

describeChange("reopenGameResult", {
  call: (owner) => reopenGameResult(owner, reopening),
  document: ReopenGameResultDocument,
  answer: { reopenGameResult: { __typename: "ReopenGameResultResponse" } },
  input: reopening,
});

const redsWin = { gameId: "1", winnerSideId: "10" };

describeChange("forfeitGame", {
  call: (owner) => forfeitGame(owner, redsWin),
  document: ForfeitGameDocument,
  answer: { forfeitGame: { __typename: "ForfeitGameResponse" } },
  input: redsWin,
});

describeChange("recordGameWithoutScore", {
  call: (owner) => recordGameWithoutScore(owner, redsWin),
  document: RecordGameWithoutScoreDocument,
  answer: { recordGameWithoutScore: { __typename: "RecordGameWithoutScoreResponse" } },
  input: redsWin,
});
