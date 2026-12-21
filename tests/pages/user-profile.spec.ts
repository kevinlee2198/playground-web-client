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
});
