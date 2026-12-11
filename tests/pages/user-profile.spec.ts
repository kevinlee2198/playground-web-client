import type { Page } from "@playwright/test";
import { http, HttpResponse } from "msw";
import { test, expect, withMeGuardMap } from "../fixtures/test-fixtures";
import { extractOperationField } from "../fixtures/graphql-handlers";
import {
  calendarDayDaysAgo,
  mockEmptyGamesResponse,
  mockGame,
  mockGamesListResponse,
  mockLoggedGame,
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
    const day = calendarDayDaysAgo(1);
    const game = mockLoggedGame({ startDay: day, startDate: `${day}T06:00:00Z` });
    const expected = new Intl.DateTimeFormat("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    }).format(new Date(`${day}T00:00:00Z`));
    msw.use(
      withMeGuardMap({
        user: mockUserResponse(),
        games: mockGamesListResponse([game]),
      }),
    );
    await authenticatedPage.goto("/en/user/otheruser");
    const card = authenticatedPage.locator("main a[href$='/game/game-logged-1']");
    await expect(card.locator(`time[datetime="${day}"]`)).toHaveText(expected);
    await expect(card).not.toContainText(/ago|just now/i);
  });
});
