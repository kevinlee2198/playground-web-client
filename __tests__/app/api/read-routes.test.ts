// @vitest-environment node
import "next/dist/server/node-environment-baseline";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { startKeycloakStub, type KeycloakStub } from "../../../tests/fixtures/keycloak-stub";
import { ChatRoomRole, GameRole, GameSortField, GameStatus, SortDirection } from "@/graphql/enums.generated";
import { basketballGameList } from "../../helpers/basketball-game-card";
import { APP_URL, createCookieJar, createSignedInJar, loadAuth, type CookieJar } from "../../helpers/keycloak-auth";
import { runRouteHandler } from "../../helpers/next-request";
import { buildConnection } from "../../../tests/fixtures/mock-data/connection";
import { mockChange } from "../../../tests/fixtures/mock-data/game-changes";
import { MADE_UP_TOKEN } from "../../../tests/fixtures/mock-data/games";
import { mockMyGroups } from "../../../tests/fixtures/mock-data/group-page";
import { mockGroupGamesOfDay, mockGroupPeople } from "../../../tests/fixtures/mock-data/groups";
import { mockMembers } from "../../../tests/fixtures/mock-data/members";
import { mockDecision } from "../../../tests/fixtures/mock-data/reports";
import {
  mockDraftGame,
  mockMyLeagues,
  mockSeasonGames,
  mockSeasonTeam,
  mockSeasonTeams,
} from "../../../tests/fixtures/mock-data/league";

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

interface ReadCall {
  path: string;
  load: () => Promise<{ GET: (request: NextRequest) => Promise<Response> }>;
  variables: object;
}

async function readAs(
  jar: CookieJar,
  { path, load, variables }: ReadCall,
  data: object = {},
  errors?: object[],
) {
  const { GET } = await load();
  const send = vi.fn<typeof fetch>(async () => Response.json({ data, errors }));
  vi.stubGlobal("fetch", send);
  const query = new URLSearchParams({ variables: JSON.stringify(variables) });

  const response = await runRouteHandler(jar, () =>
    GET(new NextRequest(`${APP_URL}/api/read/${path}?${query}`)),
  );

  return {
    result: await response.json(),
    sent: send.mock.calls.map(([, request]) => ({
      hasToken: new Headers(request?.headers).has("authorization"),
      ...JSON.parse(String(request?.body)),
    })),
  };
}

it.each([
  ["blocked-users", () => import("@/app/api/read/blocked-users/route")],
  ["chat-messages", () => import("@/app/api/read/chat-messages/route")],
  ["chat-room", () => import("@/app/api/read/chat-room/route")],
  ["chat-room-members", () => import("@/app/api/read/chat-room-members/route")],
  ["chat-rooms", () => import("@/app/api/read/chat-rooms/route")],
  ["current-user", () => import("@/app/api/read/current-user/route")],
  ["decides-reports", () => import("@/app/api/read/decides-reports/route")],
  ["feed-games", () => import("@/app/api/read/feed-games/route")],
  ["follow-requests", () => import("@/app/api/read/follow-requests/route")],
  ["game-changes", () => import("@/app/api/read/game-changes/route")],
  ["game-members", () => import("@/app/api/read/game-members/route")],
  ["group-dates", () => import("@/app/api/read/group-dates/route")],
  ["group-games", () => import("@/app/api/read/group-games/route")],
  ["group-people", () => import("@/app/api/read/group-people/route")],
  ["groups-to-add-to", () => import("@/app/api/read/groups-to-add-to/route")],
  ["guests", () => import("@/app/api/read/guests/route")],
  ["members", () => import("@/app/api/read/members/route")],
  ["mutual-follows", () => import("@/app/api/read/mutual-follows/route")],
  ["my-games", () => import("@/app/api/read/my-games/route")],
  ["my-groups", () => import("@/app/api/read/my-groups/route")],
  ["my-leagues", () => import("@/app/api/read/my-leagues/route")],
  ["not-answered", () => import("@/app/api/read/not-answered/route")],
  ["notifications", () => import("@/app/api/read/notifications/route")],
  ["report-decisions", () => import("@/app/api/read/report-decisions/route")],
  ["reported-file", () => import("@/app/api/read/reported-file/route")],
  ["schedule-draft", () => import("@/app/api/read/schedule-draft/route")],
])(
  "%s asks for a sign-in and sends nothing when there is no session",
  async (path, load) => {
    const { result, sent } = await readAs(createCookieJar(), { path, load, variables: {} });

    expect(result).toEqual({ kind: "signIn" });
    expect(sent).toEqual([]);
  },
);

const blockedUsers = {
  edges: [{ node: { id: "51", displayName: "Blocked 51" } }],
  pageInfo: { hasNextPage: false, endCursor: null },
};
const chatMessages = {
  edges: [{ node: { __typename: "TextChatMessage", id: "31", content: "Hello" } }],
  pageInfo: { hasPreviousPage: false, startCursor: null },
};
const chatRoom = { __typename: "GroupChatRoom", id: "21", name: "Sunday Group" };
const chatRoomMembers = {
  edges: [{ node: { id: "51", role: ChatRoomRole.MEMBER, user: { id: "11", displayName: "Ada" } } }],
  pageInfo: { hasNextPage: false, endCursor: null },
};
const chatRooms = {
  edges: [{ node: { __typename: "GroupChatRoom", id: "21", name: "Sunday Group" } }],
  pageInfo: { hasNextPage: false, endCursor: null },
};
const guests = {
  edges: [{ node: { id: "71", displayName: "Gus" } }],
  pageInfo: { hasNextPage: false, endCursor: null },
};
const groupPeople = mockGroupPeople([{ id: "81", name: "Jamie" }]);
const notAnswered = {
  edges: [{ node: { id: "81", person: { name: "Ada", user: null } } }],
  pageInfo: { hasNextPage: false, endCursor: null },
};
const changes = buildConnection([mockChange()]);
const people = mockMembers();
const members = {
  edges: [{ node: { id: "1", role: GameRole.OWNER, user: { id: "11", displayName: "Ada" } } }],
};
const myLeagues = mockMyLeagues();
const myGroups = mockMyGroups();
const noGames = buildConnection([]);
const reportDecisions = buildConnection([mockDecision()]);
const mutualFollows = {
  edges: [{ node: { id: "11", username: "ada", displayName: "Ada", profilePicture: null } }],
  pageInfo: { hasNextPage: false, endCursor: null },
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
    path: "guests",
    load: () => import("@/app/api/read/guests/route"),
    variables: { search: "Jam", after: "cursor-20" },
    data: { me: { guests } },
    list: guests,
    asksFor:
      "($search:String$first:Int=20$after:String){me{guests(search:$search first:$first after:$after){",
  },
  {
    path: "my-groups",
    load: () => import("@/app/api/read/my-groups/route"),
    variables: { after: "cursor-20" },
    data: { myGroups },
    list: myGroups,
    asksFor: "($after:String){myGroups(first:20 after:$after){edges{node{",
  },
  ...[
    { path: "group-dates", load: () => import("@/app/api/read/group-dates/route") },
    { path: "group-games", load: () => import("@/app/api/read/group-games/route") },
  ].map((read) => ({
    ...read,
    variables: {
      groupId: "group-1",
      filter: { startAfter: "2027-01-06T05:00:00Z", statuses: ["SCHEDULED"] },
      sort: "SCHEDULED_AT_ASC",
      first: 20,
      after: "cursor-20",
    },
    data: { group: { games: noGames } },
    list: noGames,
    asksFor:
      "{group(id:$groupId){games(filter:$filter sort:$sort first:$first after:$after){edges{node{",
  })),
  {
    path: "group-people",
    load: () => import("@/app/api/read/group-people/route"),
    variables: { groupId: "group-1", nameContains: "Jam", first: 5, after: "cursor-20" },
    data: { group: { members: groupPeople } },
    list: groupPeople,
    asksFor:
      "{group(id:$groupId){members(first:$first after:$after filter:{nameContains:$nameContains}){",
  },
  {
    path: "members",
    load: () => import("@/app/api/read/members/route"),
    variables: { groupId: "group-1", nameContains: "Ad", first: 20, after: "cursor-20" },
    data: { group: { members: people } },
    list: people,
    asksFor:
      "{group(id:$groupId){members(first:$first after:$after filter:{nameContains:$nameContains}){",
  },
  {
    path: "members",
    load: () => import("@/app/api/read/members/route"),
    variables: { leagueId: "7", seasonId: "71", nameContains: "Ad", first: 20 },
    data: { league: { members: people } },
    list: people,
    asksFor:
      "{league(idOrSlug:$leagueId){" +
      "members(first:$first after:$after filter:{nameContains:$nameContains}){",
  },
  {
    path: "not-answered",
    load: () => import("@/app/api/read/not-answered/route"),
    variables: { gameId: "1", after: "cursor-20" },
    data: { game: { answers: { notAnswered } } },
    list: notAnswered,
    asksFor:
      "($gameId:ID!$after:String){game(id:$gameId){answers{notAnswered(first:20 after:$after){",
  },
  {
    path: "chat-messages",
    load: () => import("@/app/api/read/chat-messages/route"),
    variables: { chatRoomId: "21", before: "cursor-25" },
    data: { chatRoom: { chatMessages } },
    list: chatMessages,
    asksFor:
      "($chatRoomId:ID!$before:String){chatRoom(id:$chatRoomId){chatMessages(last:25 before:$before){",
  },
  {
    path: "chat-room",
    load: () => import("@/app/api/read/chat-room/route"),
    variables: { id: "21" },
    data: { chatRoom },
    list: chatRoom,
    asksFor: "($id:ID!){chatRoom(id:$id){",
  },
  {
    path: "chat-room-members",
    load: () => import("@/app/api/read/chat-room-members/route"),
    variables: { chatRoomId: "21", after: "cursor-50" },
    data: { chatRoom: { members: chatRoomMembers } },
    list: chatRoomMembers,
    asksFor:
      "($chatRoomId:ID!$after:String){chatRoom(id:$chatRoomId){members(first:50 after:$after){",
  },
  {
    path: "chat-rooms",
    load: () => import("@/app/api/read/chat-rooms/route"),
    variables: { after: "cursor-20" },
    data: { chatRooms },
    list: chatRooms,
    asksFor: "($after:String){chatRooms(first:20 after:$after){edges{node{",
  },
  {
    path: "game-changes",
    load: () => import("@/app/api/read/game-changes/route"),
    variables: { gameId: "7", after: "cursor-20" },
    data: { game: { changes } },
    list: changes,
    asksFor: "($gameId:ID!$after:String){game(id:$gameId){changes(first:20 after:$after){",
  },
  {
    path: "game-members",
    load: () => import("@/app/api/read/game-members/route"),
    variables: { gameId: "7", token: MADE_UP_TOKEN },
    data: { game: { members } },
    list: members,
    asksFor: "($gameId:ID!$token:String){game(id:$gameId token:$token){members(first:50){",
  },
  {
    path: "mutual-follows",
    load: () => import("@/app/api/read/mutual-follows/route"),
    variables: { after: "cursor-50" },
    data: { mutualFollows },
    list: mutualFollows,
    asksFor: "($after:String){mutualFollows(first:50 after:$after){edges{node{...UserRef}}",
  },
  {
    path: "my-leagues",
    load: () => import("@/app/api/read/my-leagues/route"),
    variables: { after: "cursor-20" },
    data: { myLeagues },
    list: myLeagues,
    asksFor: "($after:String){myLeagues(first:20 after:$after){edges{node{",
  },
  {
    path: "report-decisions",
    load: () => import("@/app/api/read/report-decisions/route"),
    variables: { after: "cursor-20" },
    data: { reportDecisions },
    list: reportDecisions,
    asksFor: "($after:String){reportDecisions(first:20 after:$after){edges{node{",
  },
])("$path gives a person what they asked for, with their token", async ({ data, list, asksFor, ...call }) => {
  const { result, sent } = await readAs(signedIn, call, data);

  expect(result).toEqual({ kind: "loaded", data: list });
  expect(sent).toEqual([
    expect.objectContaining({
      hasToken: true,
      variables: call.variables,
      query: expect.stringContaining(asksFor),
    }),
  ]);
});

it("group-games-of-day gives the games of a day to a person who is signed in, and asks anyone else to", async () => {
  const games = mockGroupGamesOfDay([]);
  const call = {
    path: "group-games-of-day",
    load: () => import("@/app/api/read/group-games-of-day/route"),
    variables: { groupId: "group-1", day: "2026-12-29", timezone: "America/New_York" },
  };
  const { result, sent } = await readAs(signedIn, call, { group: { games } });
  expect(result).toEqual({ kind: "loaded", data: games });
  expect(sent).toEqual([
    expect.objectContaining({
      hasToken: true,
      query: expect.stringContaining("{group(id:$groupId){games(filter:$filter first:20){"),
    }),
  ]);

  const visit = await readAs(createCookieJar(), call);
  expect(visit).toEqual({ result: { kind: "signIn" }, sent: [] });
});

it("schedule-draft gives a person the games with the teams they are for, as they are now", async () => {
  const games = [mockDraftGame("Reds", "Blues")];
  const north = mockSeasonTeam({ id: "1", division: { id: "n" } });
  const south = mockSeasonTeam({ id: "2", division: { id: "s" } });
  const season = { scheduleDraft: games, ...mockSeasonTeams([north, south]) };

  for (const [input, teams] of [
    [{ weeks: 10 }, [north, south]],
    [{ weeks: 10, divisionId: "n" }, [north]],
  ] as const) {
    const call = {
      path: "schedule-draft",
      load: () => import("@/app/api/read/schedule-draft/route"),
      variables: { leagueId: "7", seasonId: "71", input },
    };
    const { result, sent } = await readAs(signedIn, call, { league: { season } });

    expect(result).toEqual({ kind: "loaded", data: { games, teams } });
    expect(sent[0]).toMatchObject({ hasToken: true, variables: call.variables });
    expect(sent[0].query).toContain(
      "{league(idOrSlug:$leagueId){season(id:$seasonId){scheduleDraft(input:$input){",
    );
  }
});

const moreGames = basketballGameList();
const follows = {
  edges: [{ node: { id: "21", user: { id: "11", displayName: "Ada" } } }],
  pageInfo: { hasNextPage: false, endCursor: null },
};
const moreSeasonGames = mockSeasonGames();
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
    variables: { gameId: "7", token: MADE_UP_TOKEN, after: "cursor-12" },
    data: { game: { media: moreMedia } },
    page: moreMedia,
    asksFor: "game(id:$gameId token:$token){media(first:12 after:$after){",
  },
  {
    path: "season-games",
    load: () => import("@/app/api/read/season-games/route"),
    variables: {
      leagueId: "7",
      seasonId: "71",
      filter: { startBefore: "2027-01-06T04:59:59.999Z", leagueTeamId: "9" },
      sort: "SCHEDULED_AT_DESC",
      first: 20,
      after: "cursor-20",
    },
    data: { league: { season: { games: moreSeasonGames } } },
    page: moreSeasonGames,
    asksFor:
      "league(idOrSlug:$leagueId){season(id:$seasonId){" +
      "games(filter:$filter sort:$sort first:$first after:$after){",
  },
])("$path gives a visitor the next page, without a token", async ({ data, page, asksFor, ...call }) => {
  const { result, sent } = await readAs(createCookieJar(), call, data);

  expect(result).toEqual({ kind: "loaded", data: page });
  expect(sent).toEqual([
    expect.objectContaining({
      hasToken: false,
      variables: call.variables,
      query: expect.stringContaining(asksFor),
    }),
  ]);
});

it.each([
  [1, { kind: "loaded", data: "https://files.example/first" }],
  [2, { kind: "notFound" }],
  [3, { kind: "loaded", data: "https://files.example/third" }],
  [4, { kind: "notFound" }],
])("reported-file gives the address of copy %i alone", async (copyNumber, result) => {
  const copies = [
    { number: 1, file: { url: "https://files.example/first" } },
    { number: 2, file: null },
    { number: 3, file: { url: "https://files.example/third" } },
  ];

  const read = await readAs(
    signedIn,
    {
      path: "reported-file",
      load: () => import("@/app/api/read/reported-file/route"),
      variables: { caseId: "7", copyNumber },
    },
    { reportCase: { copies } },
  );

  expect(read.result).toEqual(result);
  expect(read.sent).toEqual([expect.objectContaining({ hasToken: true, variables: { caseId: "7" } })]);
});

it("place-search answers a visitor, without a token", async () => {
  const { POST } = await import("@/app/api/read/place-search/route");
  const placeSearch = { places: [], mapFailed: true };
  const send = vi.fn<typeof fetch>(async () => Response.json({ data: { placeSearch } }));
  vi.stubGlobal("fetch", send);
  const variables = { input: { text: "Riverside", near: null } };

  const response = await runRouteHandler(createCookieJar(), () =>
    POST(
      new NextRequest(`${APP_URL}/api/read/place-search`, {
        method: "POST",
        body: JSON.stringify(variables),
      }),
    ),
  );

  expect(await response.json()).toEqual({ kind: "loaded", data: placeSearch });
  expect(send).toHaveBeenCalledOnce();
  const [, request] = send.mock.calls[0];
  expect(new Headers(request?.headers).has("authorization")).toBe(false);
  expect(JSON.parse(String(request?.body))).toMatchObject({ variables });
});

it.each([
  ["followers", () => import("@/app/api/read/followers/route")],
  ["following", () => import("@/app/api/read/following/route")],
])("%s says not found for a list the server hides", async (path, load) => {
  const variables = { userId: "7", after: null };

  const { result } = await readAs(createCookieJar(), { path, load, variables }, { user: { [path]: null } });

  expect(result).toEqual({ kind: "notFound" });
});

describe.each([
  ["chat-room", () => import("@/app/api/read/chat-room/route"), { id: "21" }],
  ["chat-messages", () => import("@/app/api/read/chat-messages/route"), { chatRoomId: "21" }],
  ["chat-room-members", () => import("@/app/api/read/chat-room-members/route"), { chatRoomId: "21" }],
])("%s", (path, load, variables) => {
  it.each([
    ["not found", "FORBIDDEN", "notFound"],
    ["not found", "NOT_FOUND", "notFound"],
    ["that it failed", "INTERNAL_ERROR", "failed"],
  ])("says %s for a chat the server answers with %s", async (_what, classification, kind) => {
    const errors = [{ message: "No chat", extensions: { classification } }];

    const { result } = await readAs(signedIn, { path, load, variables }, { chatRoom: null }, errors);

    expect(result).toEqual({ kind });
  });
});
