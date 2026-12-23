// @vitest-environment node
import { afterAll, beforeEach, expect, it, vi } from "vitest";

const { authRequest, currentSession } = vi.hoisted(() => ({
  authRequest: vi.fn(),
  currentSession: vi.fn(),
}));

vi.mock("@/lib/graphql/request", () => ({ authRequest }));
vi.mock("@/lib/graphql/access-token", () => ({
  currentSession,
  SignedOutError: class extends Error {},
}));

import { GameCatchUpDocument } from "@/app/api/games/[id]/live/game-catch-up.generated";
import { GET } from "@/app/api/games/[id]/live/route";
import { SignedOutError } from "@/lib/graphql/access-token";
import { GameBasketballStatsDocument } from "@/lib/stats/game-stats.generated";
import { mockBasketballStatsRow } from "../../../../tests/fixtures/mock-data/game-stats";
import { startKeycloakStub } from "../../../../tests/fixtures/keycloak-stub";
import { mockGame } from "../../../../tests/fixtures/mock-data/games";
import { createSignedInJar, loadAuth } from "../../../helpers/keycloak-auth";
import { runRouteHandler } from "../../../helpers/next-request";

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

afterAll(() => {
  vi.unstubAllEnvs();
});

beforeEach(() => {
  vi.clearAllMocks();
  currentSession.mockResolvedValue(null);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

it("a visitor still gets a public game with its stats, not to be stored", async () => {
  const game = mockGame({ id: "7", revision: 3 });
  answerGame(game);

  const response = await get();

  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(await response.json()).toEqual({ game, stats: { BASKETBALL: [alice] } });
  expect(authRequest).toHaveBeenCalledWith(GameCatchUpDocument, { id: "7" });
});

it("answers a signed-in viewer of a private game", async () => {
  currentSession.mockResolvedValue({ user: { id: "1" } });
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

it("a refused session is answered 401", async () => {
  authRequest.mockRejectedValue(new SignedOutError("session"));

  const response = await get();

  expect(response.status).toBe(401);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(await response.text()).toBe("");
});

it("an outage is answered 502", async () => {
  authRequest.mockRejectedValue(new Error("GraphQL request GameCatchUp failed: unavailable"));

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

it("a session that is remembered as ended is answered as a visitor", async () => {
  vi.doUnmock("@/lib/graphql/request");
  vi.doUnmock("@/lib/graphql/access-token");
  const keycloak = await startKeycloakStub();
  const authModule = await loadAuth(keycloak);
  const jar = await createSignedInJar(authModule.auth);
  const { GET: readGame } = await import("@/app/api/games/[id]/live/route");
  const sentWithToken: boolean[] = [];
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    sentWithToken.push(new Request(input, init).headers.has("authorization"));
    return Response.json({ data: { game: mockGame({ visibility: "PRIVATE" }) } });
  });
  const read = async () =>
    (
      await runRouteHandler(jar, () =>
        readGame(new Request("http://localhost/api/games/7/live"), {
          params: Promise.resolve({ id: "7" }),
        }),
      )
    ).status;

  const whileOpen = await read();
  await authModule.rememberSessionEnd(jar.headers());
  const onceEnded = await read();
  vi.restoreAllMocks();
  await keycloak.close();

  expect([whileOpen, onceEnded]).toEqual([200, 404]);
  expect([sentWithToken[0], sentWithToken.at(-1)]).toEqual([true, false]);
});
