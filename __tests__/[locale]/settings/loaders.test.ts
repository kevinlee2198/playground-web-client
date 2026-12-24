import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { mockFetch } = vi.hoisted(() => ({ mockFetch: vi.fn() }));

vi.mock("@/lib/env", () => ({ env: { API_SERVER_URL: "http://backend.test" } }));
vi.mock("@/lib/graphql/access-token", () => ({ readToken: async () => ({ kind: "noSession" }) }));

import { loadFollowRequests } from "@/app/[locale]/settings/follow-requests/actions";
import { loadBlockedUsers, loadUserPreferences } from "@/app/[locale]/settings/actions";

const SECRET_CURSOR = "secret-cursor";
const pageInfo = { hasNextPage: false, endCursor: null };
const preferences = { profileVisibility: "PUBLIC", showGameHistory: true };
const blockedUsers = {
  edges: [{ cursor: "c", node: { id: "2", displayName: "Bob", username: "bob" } }],
  pageInfo,
};
const followRequests = {
  edges: [
    {
      cursor: "c",
      node: {
        id: "1",
        createdDate: "2026-12-01T00:00:00Z",
        requester: { id: "2", username: "jo", displayName: "Jo", profilePicture: null },
      },
    },
  ],
  pageInfo,
};
const errors = [{ message: "The picture could not be read" }];

describe.each([
  {
    operation: "UserPreferences",
    load: () => loadUserPreferences(),
    data: { me: { preferences } },
    loaded: preferences,
  },
  {
    operation: "BlockedUsers",
    load: () => loadBlockedUsers(20, SECRET_CURSOR),
    data: { blockedUsers },
    loaded: blockedUsers,
  },
  {
    operation: "FollowRequests",
    load: () => loadFollowRequests(20, SECRET_CURSOR),
    data: { followRequests },
    loaded: followRequests,
  },
])("loading $operation", ({ operation, load, data, loaded }) => {
  const log = vi.spyOn(console, "error");

  beforeEach(() => {
    vi.stubGlobal("fetch", mockFetch);
    log.mockReset().mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    mockFetch.mockReset();
  });

  it("returns the data and logs nothing when the server sends only data", async () => {
    mockFetch.mockResolvedValue(Response.json({ data }));

    expect(await load()).toEqual(loaded);
    expect(log).not.toHaveBeenCalled();
  });

  it("returns the data and logs the errors, without variables, when the server sends both", async () => {
    mockFetch.mockResolvedValue(Response.json({ data, errors }));

    expect(await load()).toEqual(loaded);
    expect(log.mock.calls).toEqual([[`GraphQL errors in ${operation}:`, ["INTERNAL_ERROR"]]]);
  });

  it("returns null and logs the errors when the server sends no data", async () => {
    mockFetch.mockResolvedValue(Response.json({ data: null, errors }));

    expect(await load()).toBeNull();
    expect(log.mock.calls).toEqual([[`GraphQL errors in ${operation}:`, ["INTERNAL_ERROR"]]]);
  });

  it("returns null and logs the operation and the status, without variables, when the request fails", async () => {
    mockFetch.mockResolvedValue(new Response(null, { status: 503 }));

    expect(await load()).toBeNull();
    expect(log.mock.calls).toEqual([
      [`GraphQL request ${operation}: unanswered (HTTP 503)`],
      [expect.any(String), new Error(`GraphQL request ${operation} failed: unanswered`)],
    ]);
    expect(log.mock.calls.flat().map(String).join(" ")).not.toContain(SECRET_CURSOR);
  });
});
