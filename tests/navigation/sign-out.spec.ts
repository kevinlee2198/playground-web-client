import type { Locator, Page } from "@playwright/test";
import { SearchUsersDocument } from "@/app/api/read/search-users/search-users.generated";
import { accountMenu, appBar, signInInTheBar } from "../fixtures/app-bar";
import { answerGames, answerPublicHome } from "../fixtures/game-list-answers";
import { answer } from "../fixtures/graphql-mock";
import { mockFoundUsers } from "../fixtures/mock-data/search";
import { answerPrivacyPage } from "../fixtures/settings-answers";
import { settingsNav } from "../fixtures/settings-nav";
import {
  isLogout,
  letKeycloakAnswer,
  logoutRequest,
  pressSignOut,
  recordDocuments,
  signIn,
  signInAs,
  signOut,
} from "../fixtures/sign-in";
import { expectSignInState } from "../fixtures/sign-in-state";
import { expect, test } from "../fixtures/test-fixtures";

const SETTINGS = "/en/settings/display";
const SEARCH = "/en/search";
const SIGN_IN_SEEN = "test.sign-in-seen";

const settingsPage = (page: Page) => page.getByRole("heading", { name: "Display" });
const main = (page: Page) => page.locator("#main-content");

function focusWindow(page: Page) {
  return page.evaluate(() => {
    window.dispatchEvent(new Event("focus"));
  });
}

async function openTab(page: Page, address = SETTINGS) {
  await page.goto(address);
  await expect(accountMenu(page)).toBeVisible({ timeout: 10_000 });
}

async function signInAt(address: string, page: Page) {
  await page.goto(address);
  await signIn(page, appBar(page));
}

function keepFocusingAndWatchTheBar(page: Page) {
  return page.evaluate((seen) => {
    setInterval(() => {
      window.dispatchEvent(new Event("focus"));
      const buttons = [...document.querySelectorAll("nav button")];
      if (buttons.some(({ textContent }) => textContent === "Sign In")) {
        sessionStorage.setItem(seen, "yes");
      }
    }, 100);
  }, SIGN_IN_SEEN);
}

async function letLogoutLeadNowhere(page: Page) {
  await page.route(isLogout, (route) =>
    route.fallback({ url: `${route.request().url()}&stay=` }),
  );
  await page.clock.install();
}

// WebKit's locators wait for the logout that never commits; `evaluate` does not.
function halfAMinuteLater(page: Page) {
  return expect.poll(async () => {
    await page.clock.fastForward(30_000);
    return page.evaluate(() => ({
      focused: (document.activeElement as HTMLElement).innerText,
      retriesInTheBar: document.querySelectorAll("nav [role=status] + button").length,
      retriesInThePage: document.querySelectorAll("[data-slot=signing-out] button").length,
      hasSettingsNav: !!document.querySelector('nav[aria-label="Settings"]')?.getClientRects().length,
      hasSettings: document.querySelectorAll("#main-content h2").length > 0,
    }));
  });
}

function showEnoughTextForWebKitToRunScriptsWhileLoading(page: Page) {
  return page.addInitScript(() => {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(`body::after { content: "${"text ".repeat(100)}" }`);
    document.adoptedStyleSheets = [sheet];
  });
}

function buttonAndWidth(page: Page) {
  return page.evaluate(() => ({
    button: document.querySelector<HTMLElement>("nav [role=status] + button")?.innerText,
    width: document.documentElement.scrollWidth,
  }));
}

async function typeSomething(page: Page) {
  const field = main(page).getByRole("textbox").first();
  await field.fill("typed");
  return field;
}

test.beforeEach(({ next }) => letKeycloakAnswer(next));

test("[CRITICAL] Sign Out always gets to Keycloak", async ({
  unauthenticatedPage: page,
  context,
  next,
}) => {
  answerPublicHome(next);
  const searching = Promise.withResolvers<void>();
  const answered = Promise.withResolvers<void>();
  next.onFetch(
    answer(SearchUsersDocument, async () => {
      searching.resolve();
      await answered.promise;
      return { data: { searchUsers: mockFoundUsers() } };
    }),
  );
  await context.route(isLogout, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 2000));
    await route.fallback();
  });
  await signInAt(SETTINGS, page);
  await appBar(page).getByPlaceholder(/search/i).first().fill("bob");
  await searching.promise;
  const documents = recordDocuments(page);

  const logout = logoutRequest(page);
  await keepFocusingAndWatchTheBar(page);
  await page.getByRole("button", { name: "Account menu", includeHidden: true }).click();
  await page.getByRole("menuitem", { name: "Sign Out" }).click();
  await logout;
  answered.resolve();

  await expect(page).toHaveURL(/\/en\/?$/, { timeout: 15_000 });
  await expect(signInInTheBar(page)).toBeVisible({ timeout: 10_000 });
  expect(await page.evaluate((seen) => sessionStorage.getItem(seen), SIGN_IN_SEEN)).toBeNull();
  expect(documents[0]).toMatch(/\/protocol\/openid-connect\/logout$/);
  expect(documents.slice(1).filter((path) => path !== "/")).toEqual(["/en"]);
});

test("[CRITICAL] after Sign Out no other tab shows the person's page", async ({
  unauthenticatedPage: page,
  context,
  next,
}) => {
  answerPublicHome(next);
  await signInAt(SETTINGS, page);
  const otherTab = await context.newPage();
  await openTab(otherTab);
  await expect(settingsPage(otherTab)).toBeVisible();

  await signOut(page);

  await expectSignInState(otherTab, SETTINGS);
  await expect(settingsPage(otherTab)).toHaveCount(0);
  await expect(signInInTheBar(otherTab)).toBeVisible();
});

test("the pressing tab is closed before the answer: the other one loads anew", async ({
  unauthenticatedPage: page,
  context,
}) => {
  await signInAt(SETTINGS, page);
  const pressingTab = await context.newPage();
  await openTab(pressingTab);
  const hasEnded = Promise.withResolvers<void>();
  await pressingTab.route("**/api/auth/sign-out", async (route) => {
    await route.fetch();
    hasEnded.resolve();
  });

  await pressSignOut(pressingTab);
  await hasEnded.promise;
  await pressingTab.close();
  await focusWindow(page);

  await expectSignInState(page, SETTINGS);
  await expect(settingsPage(page)).toHaveCount(0);
});

test("a page that was loading during Sign Out is loaded anew", async ({
  unauthenticatedPage: page,
  context,
  next,
}) => {
  answerPublicHome(next);
  answerPrivacyPage(next);
  await signInAt(SETTINGS, page);
  const held = Promise.withResolvers<void>();
  next.onFetch(async () => {
    await held.promise;
    return undefined;
  });
  const otherTab = await context.newPage();
  await showEnoughTextForWebKitToRunScriptsWhileLoading(otherTab);
  await otherTab.goto("/en/settings/privacy", { waitUntil: "commit" });
  await expect(otherTab.getByRole("status", { name: "Loading settings" })).toBeVisible();

  const logout = logoutRequest(page);
  await pressSignOut(page);
  await logout;
  await expect(signInInTheBar(otherTab)).toBeVisible({ timeout: 10_000 });
  held.resolve();

  await expectSignInState(otherTab, "/en/settings/privacy");
  await expect(otherTab.getByText("Profile visibility")).toHaveCount(0);
  await expect(signInInTheBar(page)).toBeVisible({ timeout: 10_000 });
});

test("[CRITICAL] a session that ran out leaves the page alone, also when somebody else signs in and out meanwhile", async ({
  unauthenticatedPage: page,
  context,
  next,
}) => {
  answerPublicHome(next);
  await signInAt(SEARCH, page);
  const field = await typeSomething(page);
  await context.clearCookies();

  const otherTab = await context.newPage();
  await otherTab.goto(SETTINGS);
  await signInAs("second-person", otherTab, main(otherTab));
  await expect(settingsPage(otherTab)).toBeVisible();
  await expect(field).toHaveValue("typed");
  await signOut(otherTab);
  await focusWindow(page);

  await expect(signInInTheBar(page)).toBeVisible({ timeout: 10_000 });
  await page.waitForLoadState("networkidle");
  await expect(field).toHaveValue("typed");
});

test("somebody else signed in: the first person's page is gone when its window gets the focus event, sent by this test", async ({
  unauthenticatedPage: page,
  context,
}) => {
  await signInAt(SEARCH, page);
  const field = await typeSomething(page);
  await context.clearCookies();
  const otherTab = await context.newPage();
  await otherTab.goto(SETTINGS);
  await signInAs("second-person", otherTab, main(otherTab));
  await expect(field).toHaveValue("typed");

  await focusWindow(page);

  await expect(field).not.toHaveValue("typed");
  await expect(accountMenu(page)).toBeVisible({ timeout: 10_000 });
});

test("[CRITICAL] a session that ran out: a press on Sign In right after the focus event, sent by this test, starts a sign-in", async ({
  unauthenticatedPage: page,
  context,
}) => {
  await signInAt(SEARCH, page);
  await context.clearCookies();
  await focusWindow(page);
  await expect(signInInTheBar(page)).toBeVisible({ timeout: 10_000 });
  const button = await signInInTheBar(page).boundingBox();
  const held = Promise.withResolvers<void>();
  await page.route("**/api/auth/get-session", async (route) => {
    await held.promise;
    await route.continue();
  });

  const read = page.waitForRequest("**/api/auth/get-session");
  await focusWindow(page);
  await read;
  const signingIn = page.waitForRequest("**/api/auth/sign-in/social");
  await page.mouse.click(button!.x + button!.width / 2, button!.y + button!.height / 2);

  await signingIn;
  held.resolve();
  await expect(accountMenu(page)).toBeVisible({ timeout: 10_000 });
});

test("a Sign Out that does not finish gives the focus back to the account menu", async ({
  unauthenticatedPage: page,
}) => {
  await signInAt(SETTINGS, page);
  await page.route("**/api/auth/sign-out", (route) => route.fulfill({ status: 500 }));

  await accountMenu(page).focus();
  await page.keyboard.press("Enter");
  await page.getByRole("menuitem", { name: "Sign Out" }).focus();
  await page.keyboard.press("Enter");

  await expect(page.getByText("Sign-out didn't finish.")).toBeVisible();
  await expect(accountMenu(page)).toBeFocused();
});

test("a Sign Out that does not finish, with nobody here any more: Sign In has the focus, and the message leads to Keycloak", async ({
  unauthenticatedPage: page,
  context,
  next,
}) => {
  answerPublicHome(next);
  await signInAt("/en/resource/about", page);
  await page.route("**/api/auth/sign-out", (route) => route.fulfill({ status: 500 }));
  await context.clearCookies();

  await pressSignOut(page);

  await expect(signInInTheBar(page)).toBeFocused({ timeout: 10_000 });
  const triedAgain = page.waitForResponse("**/api/auth/sign-out");
  await page.getByRole("button", { name: "Try again" }).click();
  await triedAgain;
  await expect(signInInTheBar(page)).toBeVisible({ timeout: 10_000 });
  await expect(page.getByText("Sign-out didn't finish.")).toHaveCount(1);
  await page.unroute("**/api/auth/sign-out");
  const logout = logoutRequest(page);
  await page.getByRole("button", { name: "Try again" }).click();
  await logout;
  await expect(page).toHaveURL(/\/en\/?$/);
  await expect(signInInTheBar(page)).toBeVisible({ timeout: 10_000 });
});

test("[CRITICAL] a Sign Out that did not finish, and somebody else signed in: its message signs nobody out", async ({
  unauthenticatedPage: page,
  context,
}) => {
  await signInAt("/en/resource/about", page);
  await page.route("**/api/auth/sign-out", (route) => route.fulfill({ status: 500 }));
  await context.clearCookies();
  await pressSignOut(page);
  await expect(signInInTheBar(page)).toBeFocused({ timeout: 10_000 });
  await page.unroute("**/api/auth/sign-out");
  const otherTab = await context.newPage();
  await otherTab.goto(SETTINGS);
  await signInAs("second-person", otherTab, main(otherTab));
  const signOuts: string[] = [];
  context.on("request", (request) => {
    const url = new URL(request.url());
    if (isLogout(url) || url.pathname === "/api/auth/sign-out") signOuts.push(url.pathname);
  });

  await page.getByRole("button", { name: "Try again" }).click();

  await expect(page.getByText("Sign-out didn't finish.")).toHaveCount(0);
  await expect(accountMenu(page)).toBeVisible({ timeout: 10_000 });
  await expect(settingsPage(otherTab)).toBeVisible();
  await otherTab.reload();
  await expect(settingsPage(otherTab)).toBeVisible();
  expect(signOuts).toEqual([]);
});

async function failToSignOutAt(address: string, width: number, page: Page) {
  await signInAt(address, page);
  await page.setViewportSize({ width, height: 700 });
  await page.route("**/api/auth/sign-out", (route) => route.fulfill({ status: 500 }));
  await pressSignOut(page);
  const message = page.locator("[data-slot=toast]");
  await expect(message).toBeInViewport({ ratio: 1 });
  return message;
}

async function expectGapBelow(message: Locator, other: Locator) {
  await expect(async () => {
    const { y, height } = (await message.boundingBox())!;
    const gap = (await other.boundingBox())!.y - (y + height);
    expect(gap).toBeGreaterThan(0);
    expect(gap).toBeLessThan(40);
  }).toPass({ timeout: 5000 });
}

test("on a phone the message stands right above the tab bar", async ({
  unauthenticatedPage: page,
}) => {
  const message = await failToSignOutAt(SETTINGS, 375, page);

  await expect(page.getByRole("link", { name: "New Game" })).toHaveCount(0);
  await expectGapBelow(message, page.getByRole("navigation", { name: "Main navigation" }));
});

for (const width of [375, 800]) {
  test(`at ${width} px the message stands above the New Game button, and can be closed`, async ({
    unauthenticatedPage: page,
    next,
  }) => {
    answerGames(next);
    const message = await failToSignOutAt("/en/games", width, page);
    const newGame = page.locator('a[aria-label="New Game"]');
    await expect(newGame).toBeVisible();

    await expectGapBelow(message, newGame);
    const close = (await message.locator("[data-slot=toast-close]").boundingBox())!;
    await page.mouse.click(close.x + close.width / 2, close.y + close.height / 2);

    await expect(message).toHaveCount(0);
    await expect(page).toHaveURL(/\/en\/games$/);
  });
}

test("a tab that cannot write down its load takes the first person's page away and offers to reload", async ({
  unauthenticatedPage: page,
  context,
}) => {
  await signInAt(SETTINGS, page);
  await context.clearCookies();
  const otherTab = await context.newPage();
  await otherTab.goto(SETTINGS);
  await signInAs("second-person", otherTab, main(otherTab));
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException("No", "QuotaExceededError");
    };
  });

  await focusWindow(page);

  await expect(page.getByRole("heading", { name: "This page is out of date." })).toBeFocused();
  await expect(settingsPage(page)).toHaveCount(0);
  await expect(settingsNav(page)).toBeHidden();
  await main(page).getByRole("button", { name: "Reload" }).click();
  await expect(settingsPage(page)).toBeVisible();
  await expect(settingsNav(page)).toBeVisible();
});

test("Keycloak does not answer: the settings make way for the way on", async ({
  unauthenticatedPage: page,
}) => {
  await signInAt(SETTINGS, page);
  await expect(settingsPage(page)).toBeVisible();
  await expect(settingsNav(page)).toBeVisible();
  await letLogoutLeadNowhere(page);

  const logout = logoutRequest(page);
  await pressSignOut(page);
  await logout;

  await halfAMinuteLater(page).toEqual({
    focused: "Signing you out…",
    retriesInTheBar: 0,
    retriesInThePage: 1,
    hasSettingsNav: false,
    hasSettings: false,
  });
});

test("Keycloak does not answer, on a page of nobody in particular: the bar shows the way on", async ({
  unauthenticatedPage: page,
}) => {
  await signInAt("/en/resource/about", page);
  await letLogoutLeadNowhere(page);

  const logout = logoutRequest(page);
  await pressSignOut(page);
  await logout;

  await halfAMinuteLater(page).toMatchObject({
    focused: "Try again",
    retriesInTheBar: 1,
    retriesInThePage: 0,
  });
  for (const [width, button] of [
    [320, "Sign Out"],
    [375, "Sign Out"],
    [400, "Try again"],
  ] as const) {
    await page.setViewportSize({ width, height: 640 });
    expect(await buttonAndWidth(page)).toEqual({ button, width });
  }

  const again = logoutRequest(page);
  await page.evaluate(() =>
    document.querySelector<HTMLElement>("nav [role=status] + button")?.click(),
  );
  await again;
});
