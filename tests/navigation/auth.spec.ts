import type { Locator, Page } from "@playwright/test";
import { authCookieDefaults, forgeSessionDataCookie } from "../fixtures/auth.fixture";
import { KEYCLOAK_STUB_PORT } from "../fixtures/keycloak-stub";
import { test, expect } from "../fixtures/test-fixtures";
import { answerDiscover, answerFeed, answerGames, answerPublicHome } from "../fixtures/game-list-answers";
import { answerGraphQL } from "../fixtures/graphql-mock";
import { settingsNav } from "../fixtures/settings-nav";
import { expectSignInState } from "../fixtures/sign-in-state";
import { mockMeFailureResponse, mockMeResponse } from "../fixtures/mock-data/me";

const avatarMenu = '[data-slot="dropdown-menu-trigger"]';

async function signIn(page: Page, within: Page | Locator = page) {
  const callback = page.waitForRequest(
    (request) => new URL(request.url()).pathname === "/api/auth/callback/keycloak",
  );
  await within.getByRole("button", { name: /sign in/i }).click();
  await callback;
  await expect(page.locator(avatarMenu)).toBeVisible({ timeout: 10_000 });
}

async function signOut(page: Page) {
  await page.locator(avatarMenu).click();
  await page.getByRole("menuitem", { name: "Sign Out" }).click();
  await expect(page.getByRole("button", { name: /sign in/i })).toBeVisible({ timeout: 10_000 });
}

test.describe("Signing in and out with Keycloak", () => {
  test.beforeEach(({ next }) => {
    // Not "continue": Next's test proxy then re-sends a POST body it has already read.
    next.onFetch((request) =>
      request.url.startsWith(`http://localhost:${KEYCLOAK_STUB_PORT}/`) ? fetch(request) : undefined,
    );
  });

  test("[CRITICAL] signing in comes back through /api/auth/callback/keycloak to the same page", async ({
    unauthenticatedPage,
    next,
  }) => {
    answerPublicHome(next);
    answerFeed(next);
    await unauthenticatedPage.goto("/en");

    await signIn(unauthenticatedPage);

    await expect(unauthenticatedPage).toHaveURL(/\/en$/);
  });

  test("signing out and signing in again right away", async ({ unauthenticatedPage, next }) => {
    answerPublicHome(next);
    answerFeed(next);
    await unauthenticatedPage.goto("/en");
    await signIn(unauthenticatedPage);

    await signOut(unauthenticatedPage);

    await signIn(unauthenticatedPage);
  });

  test("signing in from a page that needs a person comes back to that page", async ({
    unauthenticatedPage,
    next,
  }) => {
    answerDiscover(next);
    await unauthenticatedPage.goto("/en/games?tab=discover");

    await signIn(unauthenticatedPage, unauthenticatedPage.locator("#main-content"));

    await expect(unauthenticatedPage).toHaveURL(/\/en\/games\?tab=discover$/);
    await expect(
      unauthenticatedPage.getByRole("heading", { name: "Games", exact: true }),
    ).toBeVisible();
  });

  test("the settings' navigation comes with signing in and goes with Sign Out", async ({
    unauthenticatedPage,
    next,
  }) => {
    answerPublicHome(next);
    const main = unauthenticatedPage.locator("#main-content");
    const nav = settingsNav(unauthenticatedPage);
    await unauthenticatedPage.goto("/en/settings/display");
    await expectSignInState(unauthenticatedPage, "/en/settings/display");
    await expect(nav).toBeHidden();

    await signIn(unauthenticatedPage, main);
    await expect(nav).toBeVisible();
    await expect(main.getByRole("heading", { name: "Display" })).toBeVisible();

    await signOut(unauthenticatedPage);
    await expect(unauthenticatedPage).toHaveURL(/\/en\/?$/);
    await unauthenticatedPage.goto("/en/settings/display");
    await expectSignInState(unauthenticatedPage, "/en/settings/display");
    await expect(nav).toBeHidden();
  });

  test("signing in works over the cookies of a refused session", async ({
    unauthenticatedPage,
    context,
    next,
  }) => {
    answerPublicHome(next);
    answerFeed(next);
    await unauthenticatedPage.goto("/en");
    await signIn(unauthenticatedPage);
    await context.clearCookies({ name: /^better-auth\.account_data(\.\d+)?$/ });

    await unauthenticatedPage.goto("/en");

    await expect(unauthenticatedPage.getByRole("button", { name: /sign in/i })).toBeVisible({
      timeout: 10_000,
    });
    await unauthenticatedPage.waitForLoadState("networkidle");
    const names = (await context.cookies()).map(({ name }) => name);
    expect(names).toContain("better-auth.session_token");
    expect(names).not.toContain("better-auth.account_data");

    await signIn(unauthenticatedPage);
  });

  test("[CRITICAL] a 401 for the current user keeps the person signed in and lets them sign out", async ({
    unauthenticatedPage,
    next,
  }) => {
    answerPublicHome(next);
    answerFeed(next);
    next.onFetch(
      answerGraphQL(({ field }) =>
        field === "me" ? new Response(null, { status: 401 }) : undefined,
      ),
    );
    await unauthenticatedPage.goto("/en");
    await signIn(unauthenticatedPage);

    await unauthenticatedPage.locator(avatarMenu).click();
    await expect(unauthenticatedPage.getByRole("menuitem", { name: "Settings" })).toBeVisible();
    await expect(unauthenticatedPage.getByRole("menuitem", { name: "View Profile" })).toHaveCount(0);
    await unauthenticatedPage.getByRole("menuitem", { name: "Sign Out" }).click();

    await expect(unauthenticatedPage.getByRole("button", { name: /sign in/i })).toBeVisible({
      timeout: 10_000,
    });
  });
});

test("a soft navigation renews a session that is about to lapse", async ({
  authenticatedPage,
  context,
  next,
}) => {
  answerFeed(next);
  answerGames(next);
  await authenticatedPage.goto("/en");
  await expect(authenticatedPage.getByRole("link", { name: "Games" })).toBeVisible();
  await authenticatedPage.waitForLoadState("networkidle");
  await context.addCookies([
    {
      ...authCookieDefaults,
      name: "better-auth.session_data",
      value: await forgeSessionDataCookie(3 * 60),
    },
  ]);

  const navigation = authenticatedPage.waitForResponse(
    (response) =>
      response.request().headers()["rsc"] === "1" &&
      new URL(response.url()).pathname === "/en/games",
  );
  await authenticatedPage.getByRole("link", { name: "Games" }).click();
  const setCookie = (await (await navigation).headerValue("set-cookie")) ?? "";
  await expect(authenticatedPage.getByRole("heading", { name: "Games", exact: true })).toBeVisible();

  expect(/better-auth\.session_data=[^;]+;[^\n]*Max-Age=3600/i.test(setCookie)).toBe(true);
  const sessionData = (await context.cookies()).find(
    (cookie) => cookie.name === "better-auth.session_data",
  );
  expect(sessionData?.expires).toBeGreaterThan(Date.now() / 1000 + 55 * 60);
});

test("[CRITICAL] a backend failure while loading the current user keeps the person signed in", async ({
  authenticatedPage,
  next,
}) => {
  let backendFails = true;
  next.onFetch(
    answerGraphQL(({ field }) => {
      if (field !== "me") return undefined;
      return backendFails ? mockMeFailureResponse("INTERNAL_ERROR") : mockMeResponse();
    }),
  );
  const heading = authenticatedPage.getByRole("heading", { name: "Display" });

  await authenticatedPage.goto("/en/settings/display");
  await expect(heading).toBeVisible();
  await authenticatedPage.waitForLoadState("networkidle");
  await expect(authenticatedPage.getByRole("button", { name: /sign in/i })).toHaveCount(0);

  backendFails = false;
  await authenticatedPage.reload();

  await expect(authenticatedPage.locator(avatarMenu)).toBeVisible({ timeout: 10_000 });
  await expect(heading).toBeVisible();
});
