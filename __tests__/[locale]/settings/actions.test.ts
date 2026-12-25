import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockAuthRequest } = vi.hoisted(() => ({ mockAuthRequest: vi.fn() }));

vi.mock("@/lib/graphql/request", () => ({ authRequest: mockAuthRequest }));

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

import { revalidatePath } from "next/cache";
import { loadBlockedUsers, loadUserPreferences } from "@/app/[locale]/settings/actions";
import {
  BlockedUsersDocument,
  UserPreferencesDocument,
} from "@/app/[locale]/settings/settings.generated";

function mockSuccess(data: Record<string, unknown>) {
  mockAuthRequest.mockResolvedValueOnce({ data });
}

function mockGraphQLError(error: Record<string, unknown>) {
  mockAuthRequest.mockResolvedValueOnce({ data: null, errors: [error] });
}

function mockNetworkError() {
  mockAuthRequest.mockRejectedValueOnce(new Error("Network failure"));
}

const mockPreferences = {
  profileVisibility: "PUBLIC",
  showGameHistory: true,
};

beforeEach(() => {
  mockAuthRequest.mockReset();
});

describe("loadBlockedUsers", () => {
  const emptyConnection = {
    edges: [],
    pageInfo: { hasNextPage: false, endCursor: null },
  };

  it("returns edges and pageInfo on success", async () => {
    const mockBlockedUsers = {
      edges: [
        {
          cursor: "c1",
          node: {
            id: "2",
            displayName: "Bob Jones",
            username: "bob",
          },
        },
      ],
      pageInfo: { hasNextPage: false, endCursor: "c1" },
    };
    mockSuccess({ blockedUsers: mockBlockedUsers });

    const result = await loadBlockedUsers(10);

    expect(result).toEqual(mockBlockedUsers);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("passes pagination cursor when after is provided", async () => {
    mockSuccess({ blockedUsers: emptyConnection });

    await loadBlockedUsers(10, "cursor456");

    expect(mockAuthRequest).toHaveBeenCalledWith(BlockedUsersDocument, {
      first: 10,
      after: "cursor456",
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("returns null on top-level graphql errors", async () => {
    mockGraphQLError({ message: "Unauthorized" });

    const result = await loadBlockedUsers(10);

    expect(result).toBeNull();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("returns null on network error", async () => {
    mockNetworkError();

    const result = await loadBlockedUsers(10);

    expect(result).toBeNull();
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});

describe("loadUserPreferences", () => {
  it("returns preferences on success", async () => {
    mockSuccess({ me: { preferences: mockPreferences } });

    const result = await loadUserPreferences();

    expect(result).toEqual(mockPreferences);
    expect(mockAuthRequest).toHaveBeenCalledWith(UserPreferencesDocument);
  });

  it("returns null on GraphQL errors", async () => {
    mockGraphQLError({ message: "Unauthorized" });

    const result = await loadUserPreferences();

    expect(result).toBeNull();
  });

  it("returns null on network error", async () => {
    mockNetworkError();

    const result = await loadUserPreferences();

    expect(result).toBeNull();
  });
});
