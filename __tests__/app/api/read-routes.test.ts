// @vitest-environment node
import "next/dist/server/node-environment-baseline";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { startKeycloakStub, type KeycloakStub } from "../../../tests/fixtures/keycloak-stub";
import { GameSortField, GameStatus, SortDirection } from "@/graphql/enums.generated";
import { basketballGameList } from "../../helpers/basketball-game-card";
import { APP_URL, createCookieJar, loadAuth } from "../../helpers/keycloak-auth";
import { runRouteHandler } from "../../helpers/next-request";

let keycloak: KeycloakStub;

beforeAll(async () => {
  keycloak = await startKeycloakStub();
  await loadAuth(keycloak);
});

afterAll(async () => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  await keycloak.close();
});

it.each([
  ["current-user", () => import("@/app/api/read/current-user/route")],
  ["feed-games", () => import("@/app/api/read/feed-games/route")],
  ["follow-requests", () => import("@/app/api/read/follow-requests/route")],
  ["my-games", () => import("@/app/api/read/my-games/route")],
  ["notifications", () => import("@/app/api/read/notifications/route")],
])(
  "%s asks for a sign-in and sends nothing when there is no session",
  async (path, load) => {
    const { GET } = await load();
    const send = vi.fn();
    vi.stubGlobal("fetch", send);

    const response = await runRouteHandler(createCookieJar(), () =>
      GET(new NextRequest(`${APP_URL}/api/read/${path}?variables=%7B%7D`)),
    );

    expect(await response.json()).toEqual({ kind: "signIn" });
    expect(send).not.toHaveBeenCalled();
  },
);

it("gives a visitor more games to discover, without a token", async () => {
  const { GET } = await import("@/app/api/read/discover-games/route");
  const games = basketballGameList();
  const send = vi.fn<typeof fetch>(async () => Response.json({ data: { games } }));
  vi.stubGlobal("fetch", send);
  const variables = {
    input: { gameStatuses: [GameStatus.IN_PROGRESS] },
    sort: [{ field: GameSortField.START_DATE, direction: SortDirection.ASC }],
    after: "cursor-1",
  };
  const query = new URLSearchParams({ variables: JSON.stringify(variables) });

  const response = await runRouteHandler(createCookieJar(), () =>
    GET(new NextRequest(`${APP_URL}/api/read/discover-games?${query}`)),
  );

  expect(await response.json()).toEqual({ kind: "loaded", data: games });
  expect(send).toHaveBeenCalledOnce();
  const request = send.mock.calls[0][1];
  expect(new Headers(request?.headers).has("authorization")).toBe(false);
  expect(JSON.parse(String(request?.body)).variables).toEqual(variables);
});
