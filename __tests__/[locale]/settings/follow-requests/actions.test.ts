import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockAuthRequest } = vi.hoisted(() => ({ mockAuthRequest: vi.fn() }));

vi.mock("@/lib/graphql/request", () => ({ authRequest: mockAuthRequest }));

import { loadFollowRequests } from "@/app/[locale]/settings/follow-requests/actions";
import { FollowRequestsDocument } from "@/app/[locale]/settings/follow-requests/follow-requests.generated";

const followRequests = {
  edges: [],
  pageInfo: { hasNextPage: false, endCursor: null },
};

beforeEach(() => {
  mockAuthRequest.mockReset();
});

describe("loadFollowRequests", () => {
  it("asks for the page after the cursor and returns the connection", async () => {
    mockAuthRequest.mockResolvedValue({ data: { followRequests } });

    expect(await loadFollowRequests(20, "cursor-1")).toEqual(followRequests);
    expect(mockAuthRequest).toHaveBeenCalledWith(FollowRequestsDocument, {
      first: 20,
      after: "cursor-1",
    });
  });

  it("returns null when the server answers with errors only", async () => {
    mockAuthRequest.mockResolvedValue({
      data: null,
      errors: [{ message: "Unauthorized" }],
    });

    expect(await loadFollowRequests(20)).toBeNull();
  });

  it("returns null on a network error", async () => {
    mockAuthRequest.mockRejectedValue(new Error("Network failure"));

    expect(await loadFollowRequests(20)).toBeNull();
  });
});
