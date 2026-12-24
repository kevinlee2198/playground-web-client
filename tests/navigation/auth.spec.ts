import { randomUUID } from "node:crypto";
import { accountMenu, appBar, signInInTheBar } from "../fixtures/app-bar";
import {
  authCookieDefaults,
  forgeSessionDataCookie,
  letKeycloakRefuseTheSession,
  setAuthCookies,
} from "../fixtures/auth.fixture";
import { test, expect } from "../fixtures/test-fixtures";
import { answerDiscover, answerFeed, answerGames, answerPublicHome } from "../fixtures/game-list-answers";
import { answerGraphQL } from "../fixtures/graphql-mock";
import { settingsNav } from "../fixtures/settings-nav";
import { letKeycloakAnswer, recordDocuments, signIn, signOut } from "../fixtures/sign-in";
import { expectSignInState } from "../fixtures/sign-in-state";
import { mockMeFailureResponse, mockMeResponse } from "../fixtures/mock-data/me";

test.describe("Signing in and out with Keycloak", () => {
  test.beforeEach(({ next }) => letKeycloakAnswer(next));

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

  test("signed in in another tab: a visitor's page becomes the person's", async ({
    unauthenticatedPage,
    context,
  }) => {
    await unauthenticatedPage.goto("/en/settings/display");
    await expectSignInState(unauthenticatedPage, "/en/settings/display");
    const otherTab = await context.newPage();
    await otherTab.goto("/en/settings/display");
    await signIn(otherTab, otherTab.locator("#main-content"));
    await expectSignInState(unauthenticatedPage, "/en/settings/display");

    await unauthenticatedPage.evaluate(() =>
      document.dispatchEvent(new Event("visibilitychange")),
    );

    await expect(unauthenticatedPage.getByRole("heading", { name: "Display" })).toBeVisible();
    await expect(accountMenu(unauthenticatedPage)).toBeVisible({ timeout: 10_000 });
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

    await accountMenu(unauthenticatedPage).click();
    await expect(unauthenticatedPage.getByRole("menuitem", { name: "Settings" })).toBeVisible();
    await expect(unauthenticatedPage.getByRole("menuitem", { name: "View Profile" })).toHaveCount(0);
    await unauthenticatedPage.keyboard.press("Escape");
    await expect(unauthenticatedPage.getByRole("menu")).toHaveCount(0);

    await signOut(unauthenticatedPage);
  });
});

test.describe("Keycloak refuses the session, and the person follows a link", () => {
  test.beforeEach(async ({ unauthenticatedPage, context, next }) => {
    letKeycloakAnswer(next);
    await setAuthCookies(context, randomUUID());
    await unauthenticatedPage.goto("/en/settings/display");
    await expect(accountMenu(unauthenticatedPage)).toBeVisible({ timeout: 10_000 });
    await unauthenticatedPage.waitForLoadState("networkidle");
    await letKeycloakRefuseTheSession(context);
  });

  test("a refused session met by a link ends in one full load: sign-in state, and Sign In in the bar", async ({
    unauthenticatedPage,
  }) => {
    const documents = recordDocuments(unauthenticatedPage);

    const link = settingsNav(unauthenticatedPage).getByRole("link", { name: "Privacy" });
    await link.focus();
    await link.press("Enter");

    await expect(signInInTheBar(unauthenticatedPage)).toBeVisible({ timeout: 10_000 });
    await expectSignInState(unauthenticatedPage, "/en/settings/privacy");
    await expect(accountMenu(unauthenticatedPage)).toHaveCount(0);
    await unauthenticatedPage.waitForLoadState("networkidle");
    expect(documents).toEqual(["/en/settings/privacy"]);
  });

  test("after a refusal nothing on the page looks signed in", async ({
    unauthenticatedPage,
    next,
  }) => {
    answerPublicHome(next);

    const link = appBar(unauthenticatedPage).getByRole("link", { name: "Playground" });
    await link.focus();
    await link.press("Enter");

    await expect(signInInTheBar(unauthenticatedPage)).toBeVisible({ timeout: 10_000 });
    await expect(accountMenu(unauthenticatedPage)).toHaveCount(0);
    await expect(unauthenticatedPage.locator('nav a[href="/en/game"]')).toHaveCount(0);
    await expect(
      unauthenticatedPage.getByRole("navigation", { name: "Main navigation" }),
    ).toHaveCount(0);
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

  await expect(accountMenu(authenticatedPage)).toBeVisible({ timeout: 10_000 });
  await expect(heading).toBeVisible();
});
