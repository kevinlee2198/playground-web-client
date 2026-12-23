import { beforeEach, expect, it, vi } from "vitest";

const { authRequest, getSession } = vi.hoisted(() => ({
  authRequest: vi.fn(),
  getSession: vi.fn(),
}));

vi.mock("@/lib/graphql/request", () => ({ authRequest }));
vi.mock("@/lib/auth", () => ({ auth: { api: { getSession } } }));

import { GameCatchUpDocument } from "@/app/api/games/[id]/live/game-catch-up.generated";
import { GET } from "@/app/api/games/[id]/live/route";
import { GameBasketballStatsDocument } from "@/lib/stats/game-stats.generated";
import { mockBasketballStatsRow } from "../../../../tests/fixtures/mock-data/game-stats";
import { mockGame } from "../../../../tests/fixtures/mock-data/games";

const alice = mockBasketballStatsRow({ points: 12 });
const hidden = { ...mockBasketballStatsRow({ id: "2" }), user: { __typename: "HiddenUser" } };

function answerGame(game: unknown, ...classifications: string[]) {
  authRequest.mockImplementation(async (document: string) => {
    if (document === GameCatchUpDocument) {
      return {
        data: { game },
        errors: classifications.map((classification) => ({ extensions: { classification } })),
      };
    }
    if (document === GameBasketballStatsDocument) {
      return {
        data: {
          stats: {
            edges: [{ node: alice }, { node: hidden }],
            pageInfo: { hasNextPage: false, endCursor: null },
          },
        },
      };
    }
  });
}

function get() {
  return GET(new Request("http://localhost/api/games/7/live"), {
    params: Promise.resolve({ id: "7" }),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  getSession.mockResolvedValue(null);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

it("answers a signed-out viewer of a public game with the game and the stats, not to be stored", async () => {
  const game = mockGame({ id: "7", revision: 3 });
  answerGame(game);

  const response = await get();

  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(await response.json()).toEqual({ game, stats: { BASKETBALL: [alice] } });
  expect(authRequest).toHaveBeenCalledWith(GameCatchUpDocument, { id: "7" });
});

it("answers a signed-in viewer of a private game", async () => {
  getSession.mockResolvedValue({ user: { id: "1" } });
  answerGame(mockGame({ visibility: "PRIVATE" }));

  expect((await get()).status).toBe(200);
});

it.each([
  ["absent", null, []],
  ["not found", null, ["NOT_FOUND"]],
  ["hidden", null, ["FORBIDDEN"]],
  ["private, for a signed-out viewer", mockGame({ visibility: "PRIVATE" }), []],
])("says the same of a game that is %s", async (_what, game, classifications) => {
  answerGame(game, ...classifications);

  const response = await get();

  expect(response.status).toBe(404);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(await response.text()).toBe("");
});

it("answers with an error when the game could not be read", async () => {
  authRequest.mockRejectedValue(new Error("The backend is away"));

  const response = await get();

  expect(response.status).toBe(502);
  expect(await response.text()).toBe("");
});

it.each([
  ["INTERNAL_ERROR", ["INTERNAL_ERROR"]],
  ["another error beside NOT_FOUND", ["NOT_FOUND", "INTERNAL_ERROR"]],
])("does not call a game absent when the backend answers %s", async (_what, classifications) => {
  answerGame(null, ...classifications);

  const response = await get();

  expect(response.status).toBe(502);
  expect(response.headers.get("cache-control")).toBe("no-store");
});

it("answers with the game when only its stats could not be read", async () => {
  const game = mockGame();
  answerGame(game);
  const answered = authRequest.getMockImplementation()!;
  authRequest.mockImplementation(async (document: string) => {
    if (document === GameBasketballStatsDocument) throw new Error("The stats are away");
    return answered(document);
  });

  expect(await (await get()).json()).toEqual({ game, stats: { BASKETBALL: null } });
});
