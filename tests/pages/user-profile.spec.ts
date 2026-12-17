import type { Page } from "@playwright/test";
import { http, HttpResponse } from "msw";
import { test, expect, withMeGuardMap } from "../fixtures/test-fixtures";
import { extractOperationField } from "../fixtures/graphql-handlers";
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
  return http.post("*/graphql", async ({ request }) => {
    const body = (await request.json()) as { query: string };
    const field = extractOperationField(body.query);
    if (field === "me") return HttpResponse.json(mockMeResponse());
    if (field === "user") return HttpResponse.json(mockUserResponse());
    if (field === "games") {
      return HttpResponse.json(
        request.headers.has("authorization")
          ? mockGamesListResponse([mockGame({ id: HISTORY_GAME_ID })])
          : mockEmptyGamesResponse(),
      );
    }
    return HttpResponse.json({ data: {} });
  });
}

function hiddenHistoryHandler(
  requestedFields: string[],
  userOverrides: Record<string, unknown> = {},
) {
  return http.post("*/graphql", async ({ request }) => {
    const body = (await request.json()) as { query: string };
    const field = extractOperationField(body.query);
    if (field) requestedFields.push(field);
    if (field === "me") return HttpResponse.json(mockMeResponse());
    if (field === "user") {
      return HttpResponse.json(
        mockUserResponse({ gameHistoryVisible: false, ...userOverrides }),
      );
    }
    if (field === "games") {
      return HttpResponse.json(
        mockGamesListResponse([mockGame({ id: HISTORY_GAME_ID })]),
      );
    }
    return HttpResponse.json({ data: {} });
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
    msw,
  }) => {
    msw.use(
      http.post("*/graphql", async ({ request }) => {
        const body = (await request.json()) as { query: string };
        if (/\bme\s*\{/.test(body.query)) return HttpResponse.json(mockMeResponse());
        if (/\buser\s*[\({]/.test(body.query)) return HttpResponse.json(mockOwnUserResponse());
        return HttpResponse.json({ data: {} });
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
    msw,
  }) => {
    msw.use(
      http.post("*/graphql", () => HttpResponse.json(mockUserNotFoundResponse())),
    );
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
    msw,
  }) => {
    msw.use(gamesOnlyWithAuthHandler());
    await authenticatedPage.goto("/en/user/otheruser");
    await expect(
      authenticatedPage.locator(`main a[href$='/game/${HISTORY_GAME_ID}']`),
    ).toBeVisible();
  });

  test("game history is fetched anonymously when signed out", async ({
    unauthenticatedPage,
    msw,
  }) => {
    msw.use(gamesOnlyWithAuthHandler());
    await unauthenticatedPage.goto("/en/user/otheruser");
    await expect(unauthenticatedPage.getByText("No games yet.")).toBeVisible();
  });

  test("hidden game history: signed out sees the hidden state and games is never requested", async ({
    unauthenticatedPage,
    msw,
  }) => {
    const requestedFields: string[] = [];
    msw.use(hiddenHistoryHandler(requestedFields));
    await unauthenticatedPage.goto("/en/user/otheruser");
    await expectHiddenGameHistory(unauthenticatedPage, requestedFields);
  });

  test("hidden game history: signed in as someone else sees the hidden state and games is never requested", async ({
    authenticatedPage,
    msw,
  }) => {
    const requestedFields: string[] = [];
    msw.use(hiddenHistoryHandler(requestedFields));
    await authenticatedPage.goto("/en/user/otheruser");
    await expectHiddenGameHistory(authenticatedPage, requestedFields);
  });

  test("private-gated profile shows the private notice, not the hidden game history", async ({
    authenticatedPage,
    msw,
  }) => {
    msw.use(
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
    msw,
  }) => {
    msw.use(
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
    msw,
  }) => {
    msw.use(
      http.post("*/graphql", async ({ request }) => {
        const body = (await request.json()) as { query: string };
        const field = extractOperationField(body.query);
        if (field === "me") return HttpResponse.json(mockMeResponse());
        if (field === "games") return HttpResponse.json(mockEmptyGamesResponse());
        if (field === "user" && /\bfollowers\s*[({]/.test(body.query)) {
          return HttpResponse.json({ data: { user: { followers: null } } });
        }
        if (field === "user") {
          return HttpResponse.json(mockUserResponse({ followerCount: 3 }));
        }
        return HttpResponse.json({ data: {} });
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
    msw,
  }) => {
    const requestedFields: string[] = [];
    msw.use(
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
    msw,
  }) => {
    const { day, cardDate, game } = mockRecentDateOnlyGame();
    msw.use(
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

  test("unfollowing on your own Following list moves focus on, and Undo from the toast puts the person back", async ({
    authenticatedPage,
    msw,
  }) => {
    const followed = (id: number, name: string) => ({
      id,
      username: name.toLowerCase(),
      displayName: name,
      profilePicture: null,
      viewerFollowsUser: true,
      userFollowsViewer: true,
      viewerSentFollowRequest: null,
    });
    const followState = (viewerFollowsUser: boolean) => ({
      id: 11,
      viewerFollowsUser,
      userFollowsViewer: true,
      viewerSentFollowRequest: null,
      followerCount: 1,
      followingCount: 1,
    });
    msw.use(
      http.post("*/graphql", async ({ request }) => {
        const body = (await request.json()) as { query: string };
        const field = extractOperationField(body.query);
        if (field === "me") return HttpResponse.json(mockMeResponse());
        if (field === "games") return HttpResponse.json(mockEmptyGamesResponse());
        if (field === "user" && /\bfollowing\s*[({]/.test(body.query)) {
          return HttpResponse.json({
            data: {
              user: {
                following: {
                  edges: [
                    { node: { id: "f-ada", following: followed(11, "Ada") } },
                    { node: { id: "f-grace", following: followed(12, "Grace") } },
                  ],
                  pageInfo: { hasNextPage: false, endCursor: null },
                },
              },
            },
          });
        }
        if (field === "user") {
          const own = mockOwnUserResponse();
          return HttpResponse.json({ data: { user: { ...own.data.user, followingCount: 2 } } });
        }
        if (field === "unfollowUser") {
          return HttpResponse.json({
            data: {
              unfollowUser: {
                __typename: "UnfollowUserResponse",
                user: followState(false),
                wasMutualFollow: true,
              },
            },
          });
        }
        if (field === "followUser") {
          return HttpResponse.json({
            data: {
              followUser: { __typename: "FollowUserResponse", user: followState(true) },
            },
          });
        }
        return HttpResponse.json({ data: {} });
      }),
    );
    await authenticatedPage.goto("/en/user/testuser");
    await authenticatedPage
      .getByRole("main")
      .getByRole("button", { name: "2 Following" })
      .click();
    const dialog = authenticatedPage.getByRole("dialog", { name: "Following" });

    await dialog.getByRole("button", { name: "Unfollow Ada" }).click();

    await expect(dialog.getByRole("link", { name: "Ada" })).toHaveCount(0);
    await expect(dialog.getByRole("button", { name: "Unfollow Grace" })).toBeFocused();

    await authenticatedPage.getByRole("button", { name: "Undo" }).press("Enter");

    await expect(dialog.getByRole("listitem")).toHaveCount(2);
    await expect(dialog.getByRole("listitem").first()).toContainText("Ada");
    await expect(dialog.getByRole("button", { name: "Unfollow Ada" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });
});
