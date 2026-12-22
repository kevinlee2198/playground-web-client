import { beforeEach, describe, expect, it, vi } from "vitest";

const { getAuthHeaders, fetchMock } = vi.hoisted(() => ({
  getAuthHeaders: vi.fn(),
  fetchMock: vi.fn(),
}));

vi.mock("@/lib/graphql/auth-headers", () => ({ getAuthHeaders }));
vi.mock("@/lib/env", () => ({ env: { API_SERVER_URL: "http://backend" } }));
vi.mock("@/lib/auth", () => ({ auth: { api: { getSession: vi.fn() } } }));

import { loadMoreGames } from "@/app/[locale]/game/actions";
import { MoreGamesDocument } from "@/app/[locale]/game/more-games.generated";
import {
  GameSortField,
  GameStatus,
  SortDirection,
  SportType,
} from "@/graphql/enums.generated";
import { basketballGameList } from "../../helpers/basketball-game-card";

const sort = { field: GameSortField.START_DATE, direction: SortDirection.DESC };
const games = basketballGameList();

function answerWith(body: unknown) {
  fetchMock.mockImplementation(async () => Response.json(body));
}

function sent() {
  const [, { headers, body }] = fetchMock.mock.lastCall!;
  return { headers, body: JSON.parse(body) };
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  getAuthHeaders.mockReset().mockResolvedValue({ Authorization: "Bearer token" });
  vi.spyOn(console, "error").mockImplementation(() => {});
  answerWith({ data: { games } });
});

describe("loadMoreGames", () => {
  it("sends the filters, the sort and the cursor as variables", async () => {
    const filters = {
      sportType: SportType.TENNIS,
      gameStatus: GameStatus.COMPLETE,
      startAfter: "2026-01-01T00:00:00Z",
      startBefore: undefined,
      nearLocation: { latitude: 30.27, longitude: -97.74, radiusMeters: 40234 },
    };

    expect(await loadMoreGames(filters, sort, "cursor1")).toEqual(games);

    const { headers, body } = sent();
    expect(headers).toMatchObject({ Authorization: "Bearer token" });
    expect(body.query).toBe(MoreGamesDocument);
    expect(body.variables).toEqual({
      input: {
        sportType: "TENNIS",
        gameStatus: "COMPLETE",
        startAfter: "2026-01-01T00:00:00Z",
        nearLocation: { latitude: 30.27, longitude: -97.74, radiusMeters: 40234 },
      },
      sort: [{ field: "START_DATE", direction: "DESC" }],
      after: "cursor1",
    });
  });

  it("sends a signed-out visitor's request with the same document and no token", async () => {
    getAuthHeaders.mockResolvedValue({});

    expect(await loadMoreGames({}, sort, "cursor1")).toEqual(games);

    const { headers, body } = sent();
    expect(headers).not.toHaveProperty("Authorization");
    expect(body.query).toBe(MoreGamesDocument);
  });

  it("returns the games when errors came with them", async () => {
    answerWith({ data: { games }, errors: [{ message: "part of it failed" }] });

    expect(await loadMoreGames({}, sort, "cursor1")).toEqual(games);
  });

  it("returns null when there is no data", async () => {
    answerWith({ data: null, errors: [{ message: "failed" }] });

    expect(await loadMoreGames({}, sort, "cursor1")).toBeNull();
  });

  it("returns null when the request fails", async () => {
    fetchMock.mockRejectedValue(new Error("Network error"));

    expect(await loadMoreGames({}, sort, "cursor1")).toBeNull();
  });
});
