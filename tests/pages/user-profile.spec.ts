import type { Page } from "@playwright/test";
import { test, expect, withMeGuardMap } from "../fixtures/test-fixtures";
import { answerGraphQL } from "../fixtures/graphql-mock";
import {
  mockEmptyGamesResponse,
  mockGame,
  mockGamesListResponse,
  mockRecentDateOnlyGame,
} from "../fixtures/mock-data/games";
import { mockMeResponse } from "../fixtures/mock-data/me";
import {
  mockOwnUserResponse,
  mockUserNotFoundResponse,
  mockUserResponse,
} from "../fixtures/mock-data/user";

const HISTORY_GAME_ID = "profile-history-game";

function gamesOnlyWithAuthHandler() {
  return answerGraphQL(({ field, headers }) => {
    if (field === "me") return mockMeResponse();
    if (field === "user") return mockUserResponse();
    if (field === "games") {
      return headers.has("authorization")
        ? mockGamesListResponse([mockGame({ id: HISTORY_GAME_ID })])
        : mockEmptyGamesResponse();
    }
    return { data: {} };
  });
}

function hiddenHistoryHandler(
  requestedFields: string[],
  userOverrides: Record<string, unknown> = {},
) {
  return answerGraphQL(({ field }) => {
    if (field) requestedFields.push(field);
    if (field === "me") return mockMeResponse();
    if (field === "user") {
      return mockUserResponse({ gameHistoryVisible: false, ...userOverrides });
    }
    if (field === "games") {
      return mockGamesListResponse([mockGame({ id: HISTORY_GAME_ID })]);
    }
    return { data: {} };
  });
}

async function expectHiddenGameHistory(page: Page, requestedFields: string[]) {
  await expect(page.getByRole("heading", { name: "Game History" })).toBeVisible();
  await expect(page.getByText("Game history is hidden")).toBeVisible();
  await expect(
    page.getByText("Other User doesn't show their games on their profile."),
  ).toBeVisible();
  await expect(
    page.locator(`main a[href$='/game/${HISTORY_GAME_ID}']`),
  ).toHaveCount(0);
  expect(requestedFields).toContain("user");
  expect(requestedFields).not.toContain("games");
}

test.describe("User Profile Page", () => {
  test("[CRITICAL] unauthenticated: public profile renders", async ({
    unauthenticatedPage,
  }) => {
    await unauthenticatedPage.goto("/en/user/otheruser");
    await expect(unauthenticatedPage.getByRole("heading", { name: "Other User" })).toBeVisible();
    await expect(unauthenticatedPage.getByText("@otheruser")).toBeVisible();
  });

  test("[CRITICAL] authenticated own profile: renders with edit", async ({
    authenticatedPage,
    next,
  }) => {
    next.onFetch(
      answerGraphQL(({ query }) => {
        if (/\bme\s*\{/.test(query)) return mockMeResponse();
        if (/\buser\s*[\({]/.test(query)) return mockOwnUserResponse();
        return { data: {} };
      }),
    );
    await authenticatedPage.goto("/en/user/testuser");
    await expect(authenticatedPage.getByRole("heading", { name: "Test User" })).toBeVisible();
  });

  test("authenticated other profile: renders", async ({
    authenticatedPage,
  }) => {
    await authenticatedPage.goto("/en/user/otheruser");
    await expect(authenticatedPage.getByRole("heading", { name: "Other User" })).toBeVisible();
  });

  test("[CRITICAL] profile not found: shows 404", async ({
    unauthenticatedPage,
    next,
  }) => {
    next.onFetch(answerGraphQL(() => mockUserNotFoundResponse()));
    await unauthenticatedPage.goto("/en/user/doesnotexist");
    await expect(unauthenticatedPage.getByText("404")).toBeVisible();
    await expect(
      unauthenticatedPage.getByText("User not found"),
    ).toBeVisible();
  });

  test("game history section renders", async ({ unauthenticatedPage }) => {
    await unauthenticatedPage.goto("/en/user/otheruser");
    await expect(
      unauthenticatedPage.getByText(/game.*history|recent.*games/i).first(),
    ).toBeVisible();
  });

  test("game history is fetched as the signed-in viewer", async ({
    authenticatedPage,
    next,
  }) => {
    next.onFetch(gamesOnlyWithAuthHandler());
    await authenticatedPage.goto("/en/user/otheruser");
    await expect(
      authenticatedPage.locator(`main a[href$='/game/${HISTORY_GAME_ID}']`),
    ).toBeVisible();
  });

  test("game history is fetched anonymously when signed out", async ({
    unauthenticatedPage,
    next,
  }) => {
    next.onFetch(gamesOnlyWithAuthHandler());
    await unauthenticatedPage.goto("/en/user/otheruser");
    await expect(unauthenticatedPage.getByText("No games yet.")).toBeVisible();
  });

  test("hidden game history: signed out sees the hidden state and games is never requested", async ({
    unauthenticatedPage,
    next,
  }) => {
    const requestedFields: string[] = [];
    next.onFetch(hiddenHistoryHandler(requestedFields));
    await unauthenticatedPage.goto("/en/user/otheruser");
    await expectHiddenGameHistory(unauthenticatedPage, requestedFields);
  });

  test("hidden game history: signed in as someone else sees the hidden state and games is never requested", async ({
    authenticatedPage,
    next,
  }) => {
    const requestedFields: string[] = [];
    next.onFetch(hiddenHistoryHandler(requestedFields));
    await authenticatedPage.goto("/en/user/otheruser");
    await expectHiddenGameHistory(authenticatedPage, requestedFields);
  });

  test("private-gated profile shows the private notice, not the hidden game history", async ({
    authenticatedPage,
    next,
  }) => {
    next.onFetch(
      withMeGuardMap({
        user: mockUserResponse({
          profileVisibility: "PRIVATE",
          viewerFollowsUser: false,
          gameHistoryVisible: false,
        }),
      }),
    );
    await authenticatedPage.goto("/en/user/otheruser");
    await expect(
      authenticatedPage.getByText("This account is private"),
    ).toBeVisible();
    await expect(
      authenticatedPage.getByText("Game history is hidden"),
    ).toHaveCount(0);
  });

  test("private profile: the follow counts are plain text and the notice says why", async ({
    authenticatedPage,
    next,
  }) => {
    next.onFetch(
      withMeGuardMap({
        user: mockUserResponse({
          profileVisibility: "PRIVATE",
          viewerFollowsUser: false,
          followerCount: 3,
          followingCount: 5,
        }),
      }),
    );
    await authenticatedPage.goto("/en/user/otheruser");
    const main = authenticatedPage.getByRole("main");
    await expect(
      main.getByRole("heading", { name: "This account is private" }),
    ).toBeVisible();
    await expect(main.getByText("Followers", { exact: true })).toBeVisible();
    await expect(main.getByText("3", { exact: true })).toBeVisible();
    await expect(main.getByRole("button", { name: /Followers/ })).toHaveCount(0);
    await expect(main.getByRole("button", { name: /^\d+\s*Following$/ })).toHaveCount(0);
  });

  test("a list that turned private after the page loaded says so in the dialog, with no retry", async ({
    authenticatedPage,
    next,
  }) => {
    next.onFetch(
      answerGraphQL(({ field, query }) => {
        if (field === "me") return mockMeResponse();
        if (field === "games") return mockEmptyGamesResponse();
        if (field === "user" && /\bfollowers\s*[({]/.test(query)) {
          return { data: { user: { followers: null } } };
        }
        if (field === "user") {
          return mockUserResponse({ followerCount: 3 });
        }
        return { data: {} };
      }),
    );
    await authenticatedPage.goto("/en/user/otheruser");
    await authenticatedPage
      .getByRole("main")
      .getByRole("button", { name: "3 Followers" })
      .click();
    const dialog = authenticatedPage.getByRole("dialog", { name: "Followers" });
    await expect(dialog.getByText("This account is private")).toBeVisible();
    await expect(
      dialog.getByText("This account's full profile is only visible to followers"),
    ).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Try again" })).toHaveCount(0);
  });

  test("followed private profile with hidden history shows the hidden state, not the private notice", async ({
    authenticatedPage,
    next,
  }) => {
    const requestedFields: string[] = [];
    next.onFetch(
      hiddenHistoryHandler(requestedFields, {
        profileVisibility: "PRIVATE",
        viewerFollowsUser: true,
      }),
    );
    await authenticatedPage.goto("/en/user/otheruser");
    await expectHiddenGameHistory(authenticatedPage, requestedFields);
    await expect(
      authenticatedPage.getByText("This account is private"),
    ).toHaveCount(0);
  });

  test("a logged date-only history card shows its day without relative wording", async ({
    authenticatedPage,
    next,
  }) => {
    const { day, cardDate, game } = mockRecentDateOnlyGame();
    next.onFetch(
      withMeGuardMap({
        user: mockUserResponse(),
        games: mockGamesListResponse([game]),
      }),
    );
    await authenticatedPage.goto("/en/user/otheruser");
    const card = authenticatedPage.locator("main a[href$='/game/game-logged-1']");
    await expect(card.locator(`time[datetime="${day}"]`)).toHaveText(cardDate);
    await expect(card).not.toContainText(/ago|just now/i);
  });

  test("on your own Following list, a row unfollows and follows again with the mouse and the keyboard", async ({
    authenticatedPage,
    next,
  }) => {
    const followState = (viewerFollowsUser: boolean) => ({
      id: "11",
      viewerFollowsUser,
      userFollowsViewer: false,
      viewerSentFollowRequest: null,
      followerCount: 1,
      followingCount: 1,
    });
    next.onFetch(
      answerGraphQL(async ({ field, query }) => {
        if (field === "me") return mockMeResponse();
        if (field === "games") return mockEmptyGamesResponse();
        if (field === "user" && /\bfollowing\s*[({]/.test(query)) {
          return {
            data: {
              user: {
                following: {
                  edges: [
                    {
                      node: {
                        id: "f-ada",
                        following: {
                          id: "11",
                          username: "ada",
                          displayName: "Ada",
                          profilePicture: null,
                          viewerFollowsUser: true,
                          userFollowsViewer: false,
                          viewerSentFollowRequest: null,
                        },
                      },
                    },
                  ],
                  pageInfo: { hasNextPage: false, endCursor: null },
                },
              },
            },
          };
        }
        if (field === "user") {
          const own = mockOwnUserResponse();
          return { data: { user: { ...own.data.user, followingCount: 1 } } };
        }
        if (field === "unfollowUser") {
          await new Promise((resolve) => setTimeout(resolve, 500));
          return {
            data: {
              unfollowUser: {
                __typename: "UnfollowUserResponse",
                user: followState(false),
                wasMutualFollow: false,
              },
            },
          };
        }
        if (field === "followUser") {
          return {
            data: {
              followUser: { __typename: "FollowUserResponse", user: followState(true) },
            },
          };
        }
        return { data: {} };
      }),
    );
    await authenticatedPage.goto("/en/user/testuser");
    await authenticatedPage
      .getByRole("main")
      .getByRole("button", { name: "1 Following" })
      .click();
    const dialog = authenticatedPage.getByRole("dialog", { name: "Following" });
    const unfollow = dialog.getByRole("button", { name: "Unfollow Ada" });
    const follow = dialog.getByRole("button", { name: "Follow Ada" });

    await unfollow.click();
    await expect(follow).toBeDisabled();
    await expect(follow).toHaveCSS("pointer-events", "none");
    await expect(follow).toHaveAttribute("aria-pressed", "false");
    await expect(dialog.getByRole("link", { name: "Ada" })).toBeVisible();

    await follow.click();
    await expect(unfollow).toHaveAttribute("aria-pressed", "true");

    await unfollow.press("Enter");
    await expect(follow).toBeEnabled();
    await expect(follow).toBeFocused();
    await expect(dialog.getByRole("link", { name: "Ada" })).toBeVisible();

    await authenticatedPage.keyboard.press("Enter");
    await expect(unfollow).toBeEnabled();
    await expect(unfollow).toBeFocused();
    await expect(unfollow).toHaveAttribute("aria-pressed", "true");
  });
});
