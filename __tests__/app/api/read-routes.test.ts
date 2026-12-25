// @vitest-environment node
import "next/dist/server/node-environment-baseline";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { startKeycloakStub, type KeycloakStub } from "../../../tests/fixtures/keycloak-stub";
import { GameSortField, GameStatus, SortDirection } from "@/graphql/enums.generated";
import { basketballGameList } from "../../helpers/basketball-game-card";
import { APP_URL, createCookieJar, createSignedInJar, loadAuth, type CookieJar } from "../../helpers/keycloak-auth";
import { runRouteHandler } from "../../helpers/next-request";

let keycloak: KeycloakStub;
let signedIn: CookieJar;

beforeAll(async () => {
  keycloak = await startKeycloakStub();
  const { auth } = await loadAuth(keycloak);
  signedIn = await createSignedInJar(auth);
});

afterAll(async () => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  await keycloak.close();
});

it.each([
  ["blocked-users", () => import("@/app/api/read/blocked-users/route")],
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

it("gives a person the next page of the people they blocked, and asks for nobody by id", async () => {
  const { GET } = await import("@/app/api/read/blocked-users/route");
  const blockedUsers = {
    edges: [{ node: { id: "51", displayName: "Blocked 51" } }],
    pageInfo: { hasNextPage: false, endCursor: null },
  };
  const send = vi.fn<typeof fetch>(async () => Response.json({ data: { blockedUsers } }));
  vi.stubGlobal("fetch", send);
  const query = new URLSearchParams({ variables: JSON.stringify({ after: "cursor-50" }) });

  const response = await runRouteHandler(signedIn, () =>
    GET(new NextRequest(`${APP_URL}/api/read/blocked-users?${query}`)),
  );

  expect(await response.json()).toEqual({ kind: "loaded", data: blockedUsers });
  expect(send).toHaveBeenCalledOnce();
  const request = send.mock.calls[0][1];
  expect(new Headers(request?.headers).has("authorization")).toBe(true);
  const sent = JSON.parse(String(request?.body));
  expect(sent.variables).toEqual({ after: "cursor-50" });
  expect(sent.query).toContain("($after:String){blockedUsers(first:50 after:$after){");
});

const moreGames = basketballGameList();
const moreMedia = {
  edges: [{ cursor: "cursor-13", node: { __typename: "ImageMedia", id: "13" } }],
  pageInfo: { hasNextPage: false, endCursor: null },
};

it.each([
  {
    path: "discover-games",
    load: () => import("@/app/api/read/discover-games/route"),
    variables: {
      input: { gameStatuses: [GameStatus.IN_PROGRESS] },
      sort: [{ field: GameSortField.START_DATE, direction: SortDirection.ASC }],
      after: "cursor-1",
    },
    data: { games: moreGames },
    page: moreGames,
    asksFor: "first:20 after:$after)",
  },
  {
    path: "game-media",
    load: () => import("@/app/api/read/game-media/route"),
    variables: { gameId: "7", after: "cursor-12" },
    data: { game: { media: moreMedia } },
    page: moreMedia,
    asksFor: "game(id:$gameId){media(first:12 after:$after){",
  },
])("$path gives a visitor the next page, without a token", async ({ path, load, variables, data, page, asksFor }) => {
  const { GET } = await load();
  const send = vi.fn<typeof fetch>(async () => Response.json({ data }));
  vi.stubGlobal("fetch", send);
  const query = new URLSearchParams({ variables: JSON.stringify(variables) });

  const response = await runRouteHandler(createCookieJar(), () =>
    GET(new NextRequest(`${APP_URL}/api/read/${path}?${query}`)),
  );

  expect(await response.json()).toEqual({ kind: "loaded", data: page });
  expect(send).toHaveBeenCalledOnce();
  const request = send.mock.calls[0][1];
  expect(new Headers(request?.headers).has("authorization")).toBe(false);
  const sent = JSON.parse(String(request?.body));
  expect(sent.variables).toEqual(variables);
  expect(sent.query).toContain(asksFor);
});
