import { beforeEach, describe, expect, it, vi } from "vitest";

const { authRequest } = vi.hoisted(() => ({ authRequest: vi.fn() }));

vi.mock("@/lib/graphql/request", () => ({ authRequest }));

import { SportType } from "@/graphql/enums.generated";
import { SPORT_CATEGORIES } from "@/lib/stats/categories";
import { loadGameStats } from "@/lib/stats/load-game-stats";
import { STATS_QUERIES } from "@/lib/stats/queries";
import { unknownSport } from "../../helpers/unknown-sport";

const alice = { id: "1", user: { __typename: "User", id: "7" } };
const bob = { id: "3", user: { __typename: "User", id: "8" } };
const hidden = { id: "2", user: { __typename: "HiddenUser" } };

function statsPage(rows: object[], pageInfo: { hasNextPage: boolean; endCursor: string | null }) {
  return { data: { stats: { edges: rows.map((node) => ({ node })), pageInfo } } };
}

function pageBefore(endCursor: string | null, ...rows: object[]) {
  return statsPage(rows, { hasNextPage: true, endCursor });
}

function page(...rows: object[]) {
  return statsPage(rows, { hasNextPage: false, endCursor: "last" });
}

function statsOf(sportType: SportType) {
  return loadGameStats({ id: "42", sportType });
}

beforeEach(() => {
  authRequest.mockReset();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe.each(Object.values(SportType))("the stats of a %s game", (sportType) => {
  const categories = SPORT_CATEGORIES[sportType];

  function everyCategory(value: unknown) {
    return Object.fromEntries(categories.map((category) => [category, value]));
  }

  it("come from that sport's documents, for this game", async () => {
    authRequest.mockResolvedValue(page(alice));

    expect(await statsOf(sportType)).toEqual(everyCategory([alice]));
    expect(authRequest.mock.calls).toEqual(
      categories.map((category) => [
        STATS_QUERIES[category],
        { gameId: "42", first: 100, after: null },
      ]),
    );
  });

  it.each([
    ["the field is null", () => authRequest.mockResolvedValue({ data: { stats: null } })],
    ["there is no data", () => authRequest.mockResolvedValue({ errors: [{ message: "no" }] })],
    ["the request throws", () => authRequest.mockRejectedValue(new Error("503"))],
  ])("are null, not empty, when %s", async (_when, answer) => {
    answer();

    expect(await statsOf(sportType)).toEqual(everyCategory(null));
  });
});

it("shows the rows when errors came with them", async () => {
  authRequest.mockResolvedValue({ ...page(alice), errors: [{ message: "part of it failed" }] });

  expect(await statsOf(SportType.TENNIS)).toEqual({ TENNIS: [alice] });
});

it("drops the row of a hidden player", async () => {
  authRequest.mockResolvedValue(page(hidden, alice));

  expect(await statsOf(SportType.TENNIS)).toEqual({ TENNIS: [alice] });
});

it("keeps the football stats that loaded when one read fails", async () => {
  authRequest.mockImplementation(async (document: unknown) => {
    if (document === STATS_QUERIES.FOOTBALL_DEFENSIVE) throw new Error("503");
    return document === STATS_QUERIES.FOOTBALL_OFFENSIVE ? page(alice) : page();
  });

  expect(await statsOf(SportType.FOOTBALL)).toEqual({
    FOOTBALL_OFFENSIVE: [alice],
    FOOTBALL_DEFENSIVE: null,
    FOOTBALL_SPECIAL_TEAMS: [],
  });
});

it("starts the reads of a sport with several tables together", () => {
  authRequest.mockReturnValue(new Promise(() => {}));

  void statsOf(SportType.BASEBALL);

  expect(authRequest).toHaveBeenCalledTimes(3);
});

it("joins the pages of a category in order", async () => {
  authRequest.mockResolvedValueOnce(pageBefore("c1", alice)).mockResolvedValueOnce(page(bob));

  expect(await statsOf(SportType.TENNIS)).toEqual({ TENNIS: [alice, bob] });
  expect(authRequest.mock.calls.map(([, variables]) => variables.after)).toEqual([null, "c1"]);
});

it.each([
  ["throws", () => authRequest.mockRejectedValueOnce(new Error("503"))],
  ["has no data", () => authRequest.mockResolvedValueOnce({ data: null })],
])("is null, not the first page, when the second page %s", async (_what, answerSecondPage) => {
  authRequest.mockResolvedValueOnce(pageBefore("c1", alice));
  answerSecondPage();

  expect(await statsOf(SportType.TENNIS)).toEqual({ TENNIS: null });
});

it("stops, and does not pass a part off as the whole, when a next page has no cursor", async () => {
  authRequest.mockResolvedValue(pageBefore(null, alice));

  expect(await statsOf(SportType.TENNIS)).toEqual({ TENNIS: null });
  expect(authRequest).toHaveBeenCalledTimes(1);
});

it("stops, and does not pass a part off as the whole, when the next page starts where this one did", async () => {
  authRequest
    .mockResolvedValueOnce(pageBefore("c1", alice))
    .mockResolvedValueOnce(pageBefore("c1", bob))
    .mockResolvedValue(page());

  expect(await statsOf(SportType.TENNIS)).toEqual({ TENNIS: null });
  expect(authRequest).toHaveBeenCalledTimes(2);
});

it("stops, and does not pass a part off as the whole, when the pages lead round in a circle", async () => {
  authRequest
    .mockResolvedValueOnce(pageBefore("a", alice))
    .mockResolvedValueOnce(pageBefore("b", bob))
    .mockResolvedValueOnce(pageBefore("a", alice))
    .mockResolvedValue(page());

  expect(await statsOf(SportType.TENNIS)).toEqual({ TENNIS: null });
  expect(authRequest).toHaveBeenCalledTimes(3);
});

it("reads nothing for a sport the app does not know", async () => {
  expect(await statsOf(unknownSport.sportType)).toEqual({});
  expect(authRequest).not.toHaveBeenCalled();
});
