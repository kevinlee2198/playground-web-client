import { vi } from "vitest";

vi.mock("@/lib/graphql/access-token", () => import("../../helpers/accepted-token"));
vi.mock("@/lib/env", () => ({ env: { API_SERVER_URL: "http://backend" } }));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));

import { SaveGameScoreDocument } from "@/features/game-page/game-score.generated";
import { saveGameScore } from "@/features/game-page/score-actions";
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
