// @vitest-environment node
import "next/dist/server/node-environment-baseline";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { startKeycloakStub, type KeycloakStub } from "../../../tests/fixtures/keycloak-stub";
import { GameInvitationStatus, GameRole, GameSortField, GameStatus, SortDirection } from "@/graphql/enums.generated";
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
  ["game-invitations", () => import("@/app/api/read/game-invitations/route")],
  ["game-members", () => import("@/app/api/read/game-members/route")],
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

const blockedUsers = {
  edges: [{ node: { id: "51", displayName: "Blocked 51" } }],
  pageInfo: { hasNextPage: false, endCursor: null },
};
const invitations = {
  pending: {
    edges: [{ node: { id: "1", invitee: { __typename: "HiddenUser" }, status: GameInvitationStatus.PENDING } }],
  },
  accepted: { edges: [] },
};
const members = {
  edges: [{ node: { id: "1", role: GameRole.OWNER, user: { __typename: "HiddenUser" } } }],
};

it.each([
  {
    path: "blocked-users",
    load: () => import("@/app/api/read/blocked-users/route"),
    variables: { after: "cursor-50" },
    data: { blockedUsers },
    list: blockedUsers,
    asksFor: "($after:String){blockedUsers(first:50 after:$after){",
  },
  {
    path: "game-invitations",
    load: () => import("@/app/api/read/game-invitations/route"),
    variables: { gameId: "7" },
    data: { game: invitations },
    list: invitations,
    asksFor:
      "($gameId:ID!){game(id:$gameId){" +
      "pending:invitations(status:PENDING first:50){edges{node{...GameInvitation}}}" +
      "accepted:invitations(status:ACCEPTED first:50){edges{node{...GameInvitation}}}}}",
  },
  {
    path: "game-members",
    load: () => import("@/app/api/read/game-members/route"),
    variables: { gameId: "7" },
    data: { game: { members } },
    list: members,
    asksFor: "($gameId:ID!){game(id:$gameId){members(first:50){",
  },
])("$path gives a person the list, with their token", async ({ path, load, variables, data, list, asksFor }) => {
  const { GET } = await load();
  const send = vi.fn<typeof fetch>(async () => Response.json({ data }));
  vi.stubGlobal("fetch", send);
  const query = new URLSearchParams({ variables: JSON.stringify(variables) });

  const response = await runRouteHandler(signedIn, () =>
    GET(new NextRequest(`${APP_URL}/api/read/${path}?${query}`)),
  );

  expect(await response.json()).toEqual({ kind: "loaded", data: list });
  expect(send).toHaveBeenCalledOnce();
  const request = send.mock.calls[0][1];
  expect(new Headers(request?.headers).has("authorization")).toBe(true);
  const sent = JSON.parse(String(request?.body));
  expect(sent.variables).toEqual(variables);
  expect(sent.query).toContain(asksFor);
});

const moreGames = basketballGameList();
const follows = {
  edges: [{ node: { id: "21", user: { id: "11", displayName: "Ada" } } }],
  pageInfo: { hasNextPage: false, endCursor: null },
};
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
    path: "followers",
    load: () => import("@/app/api/read/followers/route"),
    variables: { userId: "7", after: "cursor-20" },
    data: { user: { followers: follows } },
    page: follows,
    asksFor:
      "user(input:{id:$userId}){followers(first:20 after:$after){edges{node{id user:follower{",
  },
  {
    path: "following",
    load: () => import("@/app/api/read/following/route"),
    variables: { userId: "7", after: "cursor-20" },
    data: { user: { following: follows } },
    page: follows,
    asksFor:
      "user(input:{id:$userId}){following(first:20 after:$after){edges{node{id user:following{",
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

it.each([
  ["followers", () => import("@/app/api/read/followers/route")],
  ["following", () => import("@/app/api/read/following/route")],
])("%s says not found for a list the server hides", async (path, load) => {
  const { GET } = await load();
  vi.stubGlobal("fetch", async () => Response.json({ data: { user: { [path]: null } } }));
  const query = new URLSearchParams({ variables: JSON.stringify({ userId: "7", after: null }) });

  const response = await runRouteHandler(createCookieJar(), () =>
    GET(new NextRequest(`${APP_URL}/api/read/${path}?${query}`)),
  );

  expect(await response.json()).toEqual({ kind: "notFound" });
});
