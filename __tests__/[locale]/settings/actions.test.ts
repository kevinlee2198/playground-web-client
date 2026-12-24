import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockAuthRequest, mockCurrentSession } = vi.hoisted(() => ({
  mockAuthRequest: vi.fn(),
  mockCurrentSession: vi.fn(),
}));

vi.mock("@/lib/graphql/request", () => ({ authRequest: mockAuthRequest }));

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

vi.mock("@/lib/graphql/access-token", () => ({ currentSession: mockCurrentSession }));

import { revalidatePath } from "next/cache";
import {
  loadBlockedUsers,
  loadUserPreferences,
  updatePreferences,
} from "@/app/[locale]/settings/actions";
import {
  BlockedUsersDocument,
  UpdateUserPreferencesDocument,
  UserPreferencesDocument,
} from "@/app/[locale]/settings/settings.generated";
import { MutationErrorType } from "@/lib/graphql-result";

function mockSuccess(data: Record<string, unknown>) {
  mockAuthRequest.mockResolvedValueOnce({ data });
}

function mockGraphQLError(error: Record<string, unknown>) {
  mockAuthRequest.mockResolvedValueOnce({ data: null, errors: [error] });
}

function mockNetworkError() {
  mockAuthRequest.mockRejectedValueOnce(new Error("Network failure"));
}

function mockUpdatePreferencesSuccess() {
  mockSuccess({
    updateUserPreferences: {
      __typename: "UpdateUserPreferencesResponse",
      preferences: mockPreferences,
    },
  });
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

describe("updatePreferences", () => {
  beforeEach(() => {
    mockCurrentSession.mockResolvedValue({ user: { id: "user-1" } });
  });

  it("returns unauthenticated error when no session", async () => {
    mockCurrentSession.mockResolvedValue(null);

    const result = await updatePreferences({ showGameHistory: false });

    expect(result).toMatchObject({
      success: false,
      errorType: MutationErrorType.UNEXPECTED_ERROR,
      message: "Not authenticated",
    });
    expect(mockAuthRequest).not.toHaveBeenCalled();
  });

  it("returns success with preferences on successful mutation", async () => {
    mockUpdatePreferencesSuccess();

    const result = await updatePreferences({ showGameHistory: true });

    expect(result).toEqual({ success: true, preferences: mockPreferences });
  });

  it("returns GraphQL error on mutation errors", async () => {
    mockGraphQLError({ message: "Permission denied" });

    const result = await updatePreferences({ showGameHistory: true });

    expect(result).toMatchObject({
      success: false,
      errorType: MutationErrorType.GRAPHQL_ERROR,
      message: "Permission denied",
    });
  });

  it("returns field and code from InvalidInputError", async () => {
    mockSuccess({
      updateUserPreferences: {
        __typename: "InvalidInputError",
        message: "m",
        field: "profileVisibility",
        code: "NULL_NOT_ALLOWED",
      },
    });

    const result = await updatePreferences({ showGameHistory: true });

    expect(result).toEqual({
      success: false,
      errorType: "InvalidInputError",
      message: "m",
      isAuthorizationError: false,
      field: "profileVisibility",
      code: "NULL_NOT_ALLOWED",
    });
  });

  it("marks top-level FORBIDDEN as an authorization error", async () => {
    mockGraphQLError({
      message: "Forbidden",
      extensions: { classification: "FORBIDDEN" },
    });

    const result = await updatePreferences({ showGameHistory: true });

    expect(result).toMatchObject({
      success: false,
      errorType: MutationErrorType.GRAPHQL_ERROR,
      isAuthorizationError: true,
    });
  });

  it("surfaces error type from non-matching typename", async () => {
    mockSuccess({
      updateUserPreferences: {
        __typename: "SomeErrorType",
        message: "Not allowed",
      },
    });

    const result = await updatePreferences({ showGameHistory: true });

    expect(result).toMatchObject({
      success: false,
      errorType: "SomeErrorType",
      message: "Not allowed",
    });
  });

  it("returns unexpected error on thrown exception", async () => {
    mockNetworkError();

    const result = await updatePreferences({ showGameHistory: true });

    expect(result).toMatchObject({
      success: false,
      errorType: MutationErrorType.UNEXPECTED_ERROR,
      message: "Failed to update preferences",
    });
  });

  it("sends only the fields it was given", async () => {
    mockUpdatePreferencesSuccess();

    await updatePreferences({
      showGameHistory: false,
      profileVisibility: "PRIVATE",
    });

    expect(mockAuthRequest.mock.calls).toEqual([
      [
        UpdateUserPreferencesDocument,
        { input: { showGameHistory: false, profileVisibility: "PRIVATE" } },
      ],
    ]);
  });

  it("refuses null, which the server does not allow, without asking it", async () => {
    const result = await updatePreferences({
      showGameHistory: null,
    } as never);

    expect(result.success).toBe(false);
    expect(mockAuthRequest).not.toHaveBeenCalled();
  });
});
