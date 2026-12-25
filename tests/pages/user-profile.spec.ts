import type { Page } from "@playwright/test";
import type { NextFixture } from "next/experimental/testmode/playwright";
import { test, expect, withMeGuardMap } from "../fixtures/test-fixtures";
import { ProfileGamesDocument } from "@/app/[locale]/user/[username]/profile-games.generated";
import { CurrentUserDocument } from "@/app/api/read/current-user/current-user.generated";
import { ConfirmUploadDocument } from "@/app/[locale]/upload/upload.generated";
import { answer, answerGraphQL } from "../fixtures/graphql-mock";
import { answerProfileGames } from "../fixtures/game-list-answers";
import { waitUntilLive } from "../fixtures/live-control";
import { mockImageResource } from "../fixtures/mock-data/chat";
import { mockGameCard, mockGameList, mockRecentDateOnlyGame } from "../fixtures/mock-data/game-cards";
import {
  mockOwnUserResponse,
  mockUserNotFoundResponse,
  mockUserResponse,
} from "../fixtures/mock-data/user";
import { acceptUpload, pngFile } from "../fixtures/upload-answers";

const HISTORY_GAME_ID = "profile-history-game";

const historyGames = [mockGameCard({ id: HISTORY_GAME_ID })];

function answerGamesOnlyWithAuth(next: NextFixture) {
  next.onFetch(
    answer(ProfileGamesDocument, (_variables, headers) => ({
      data: { games: mockGameList(headers.has("authorization") ? historyGames : []) },
    })),
  );
}

function hiddenHistoryHandler(userOverrides: Record<string, unknown> = {}) {
  return withMeGuardMap({
    user: mockUserResponse({ gameHistoryVisible: false, ...userOverrides }),
  });
}

function editName(page: Page) {
  return page.getByRole("main").getByRole("button", { name: "Edit display name" });
}

async function expectHiddenGameHistory(page: Page) {
  await expect(page.getByRole("heading", { name: "Game History" })).toBeVisible();
  await expect(page.getByText("Game history is hidden")).toBeVisible();
  await expect(
    page.getByText("Other User doesn't show their games on their profile."),
  ).toBeVisible();
}

test.describe("User Profile Page", () => {
  test("[CRITICAL] unauthenticated: public profile renders", async ({
    unauthenticatedPage,
    next,
  }) => {
    answerProfileGames(next);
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
        if (/\buser\s*[\({]/.test(query)) return mockOwnUserResponse();
        return { data: {} };
      }),
    );
    answerProfileGames(next);
    await authenticatedPage.goto("/en/user/testuser");
    await expect(authenticatedPage.getByRole("heading", { name: "Test User" })).toBeVisible();
    await expect(editName(authenticatedPage)).toBeVisible();
  });

  test("authenticated own profile: a new photo appears", async ({ authenticatedPage, next }) => {
    let profilePicture: ReturnType<typeof mockImageResource> | null = null;
    next.onFetch(
      answerGraphQL(({ field }) =>
        field === "user"
          ? { data: { user: { ...mockOwnUserResponse().data.user, profilePicture } } }
          : undefined,
      ),
    );
    answerProfileGames(next);
    acceptUpload(next);
    next.onFetch(
      answer(ConfirmUploadDocument, ({ input }) => {
        expect(input).toEqual({ resourceId: "resource-me.png" });
        profilePicture = mockImageResource();
        return { data: { confirmUpload: { __typename: "ConfirmUploadResponse" as const } } };
      }),
    );
    await authenticatedPage.route("**/test-s3-put/*", (route) => route.fulfill({ status: 200 }));
    await authenticatedPage.goto("/en/user/testuser");
    const photo = authenticatedPage.getByRole("main").getByAltText("Test User");
    const uploadPhoto = authenticatedPage.getByRole("button", { name: "Upload photo" });
    await waitUntilLive(uploadPhoto);
    await expect(photo).toHaveCount(0);

    const chooser = authenticatedPage.waitForEvent("filechooser");
    await uploadPhoto.click();
    await (await chooser).setFiles(pngFile("me.png"));
    const preview = authenticatedPage.getByRole("dialog", { name: "Upload Profile Picture" });
    await preview.getByRole("button", { name: "Upload" }).click();

    await expect(photo).toBeVisible();
    await expect(preview).toHaveCount(0);
  });

  test("a current user that cannot be read leaves the profile there, without editing", async ({
    authenticatedPage,
    next,
  }) => {
    next.onFetch(answerGraphQL(({ field }) => (field === "user" ? mockOwnUserResponse() : undefined)));
    next.onFetch(answer(CurrentUserDocument, () => new Response(null, { status: 500 })));
    answerProfileGames(next);
    await authenticatedPage.goto("/en/user/testuser");
    await expect(authenticatedPage.getByRole("heading", { name: "Test User" })).toBeVisible();
    await expect(editName(authenticatedPage)).toHaveCount(0);
  });

  test("authenticated other profile: renders", async ({
    authenticatedPage,
    next,
  }) => {
    answerProfileGames(next);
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

  test("game history section renders", async ({ unauthenticatedPage, next }) => {
    answerProfileGames(next);
    await unauthenticatedPage.goto("/en/user/otheruser");
    await expect(
      unauthenticatedPage.getByText(/game.*history|recent.*games/i).first(),
    ).toBeVisible();
  });

  test("game history is fetched as the signed-in viewer", async ({
    authenticatedPage,
    next,
  }) => {
    answerGamesOnlyWithAuth(next);
    await authenticatedPage.goto("/en/user/otheruser");
    await expect(
      authenticatedPage.locator(`main a[href$='/game/${HISTORY_GAME_ID}']`),
    ).toBeVisible();
  });

  test("game history is fetched anonymously when signed out", async ({
    unauthenticatedPage,
    next,
  }) => {
    answerGamesOnlyWithAuth(next);
    await unauthenticatedPage.goto("/en/user/otheruser");
    await expect(unauthenticatedPage.getByText("No games yet.")).toBeVisible();
  });

  test("a game history that could not be loaded offers to try again, and loads", async ({
    unauthenticatedPage,
    next,
  }) => {
    let backendDown = true;
    next.onFetch(
      answer(ProfileGamesDocument, () =>
        backendDown
          ? { data: null }
          : { data: { games: mockGameList(historyGames) } },
      ),
    );
    await unauthenticatedPage.goto("/en/user/otheruser");
    const retry = unauthenticatedPage.getByRole("button", { name: "Try again" });
    await expect(retry).toBeVisible();
    await expect(unauthenticatedPage.getByText("No games yet.")).toHaveCount(0);

    backendDown = false;
    await retry.click();

    await expect(
      unauthenticatedPage.locator(`main a[href$='/game/${HISTORY_GAME_ID}']`),
    ).toBeVisible();
    await expect(
      unauthenticatedPage.getByRole("heading", { name: "Game History" }),
    ).toBeFocused();
  });

  test("game history that came with an error is shown", async ({
    unauthenticatedPage,
    next,
  }) => {
    next.onFetch(
      answer(ProfileGamesDocument, () => ({
        data: { games: mockGameList(historyGames) },
        errors: [
          {
            message: "part of it failed",
            locations: [],
            path: ["games", "edges", 0, "node", "location"],
            extensions: { classification: "INTERNAL_ERROR" },
          },
        ],
      })),
    );
    await unauthenticatedPage.goto("/en/user/otheruser");
    await expect(
      unauthenticatedPage.locator(`main a[href$='/game/${HISTORY_GAME_ID}']`),
    ).toBeVisible();
  });

  test("hidden game history: signed out sees the hidden state and games is never requested", async ({
    unauthenticatedPage,
    next,
  }) => {
    next.onFetch(hiddenHistoryHandler());
    await unauthenticatedPage.goto("/en/user/otheruser");
    await expectHiddenGameHistory(unauthenticatedPage);
  });

  test("hidden game history: signed in as someone else sees the hidden state and games is never requested", async ({
    authenticatedPage,
    next,
  }) => {
    next.onFetch(hiddenHistoryHandler());
    await authenticatedPage.goto("/en/user/otheruser");
    await expectHiddenGameHistory(authenticatedPage);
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
        if (field === "user" && /\bfollowers\s*[({]/.test(query)) {
          return { data: { user: { followers: null } } };
        }
        if (field === "user") {
          return mockUserResponse({ followerCount: 3 });
        }
        return { data: {} };
      }),
    );
    answerProfileGames(next);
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

  test.describe("on a phone", () => {
    test.use({ viewport: { width: 390, height: 844 } });

    test("a follower's buttons are inside the window", async ({ authenticatedPage, next }) => {
      next.onFetch(
        answerGraphQL(({ field, query }) => {
          if (field === "user" && /\bfollowers\s*[({]/.test(query)) {
            return {
              data: {
                user: {
                  followers: {
                    edges: [
                      {
                        node: {
                          id: "f-ada",
                          follower: {
                            id: "11",
                            username: "ada",
                            displayName: "Ada Lovelace",
                            profilePicture: null,
                            viewerFollowsUser: false,
                            userFollowsViewer: true,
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
            return { data: { user: { ...own.data.user, followerCount: 1 } } };
          }
        }),
      );
      answerProfileGames(next);
      await authenticatedPage.goto("/en/user/testuser");
      await authenticatedPage
        .getByRole("main")
        .getByRole("button", { name: "1 Followers" })
        .click();
      const dialog = authenticatedPage.getByRole("dialog", { name: "Followers" });
      await expect(dialog.getByRole("button", { name: "Follow Ada Lovelace" })).toBeInViewport({
        ratio: 1,
      });
      await expect(
        dialog.getByRole("button", { name: "More options for Ada Lovelace" }),
      ).toBeInViewport({ ratio: 1 });
    });
  });

  test("followed private profile with hidden history shows the hidden state, not the private notice", async ({
    authenticatedPage,
    next,
  }) => {
    next.onFetch(
      hiddenHistoryHandler({
        profileVisibility: "PRIVATE",
        viewerFollowsUser: true,
      }),
    );
    await authenticatedPage.goto("/en/user/otheruser");
    await expectHiddenGameHistory(authenticatedPage);
    await expect(
      authenticatedPage.getByText("This account is private"),
    ).toHaveCount(0);
  });

  test("a logged date-only history card shows its day without relative wording", async ({
    authenticatedPage,
    next,
  }) => {
    const { day, cardDate, game } = mockRecentDateOnlyGame();
    answerProfileGames(next, [game]);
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
    answerProfileGames(next);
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
