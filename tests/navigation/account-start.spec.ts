import type { Page } from "@playwright/test";
import { MyAccountDocument } from "@/components/auth/my-account.generated";
import { OpenAccountDocument } from "@/components/auth/open-account.generated";
import { NotificationEventsDocument } from "@/features/notifications/notification-events.generated";
import { AccountState } from "@/graphql/enums.generated";
import {
  answerAccountState,
  enterBirthDate,
  letTheAnswerDecide,
} from "../fixtures/account-answers";
import { accountMenu, signInInTheBar } from "../fixtures/app-bar";
import { setAuthCookies } from "../fixtures/auth.fixture";
import { answerFeed, answerGames } from "../fixtures/game-list-answers";
import { answer } from "../fixtures/graphql-mock";
import { serveLiveEvents } from "../fixtures/live-events";
import { settingsNav } from "../fixtures/settings-nav";
import { letKeycloakAnswer, logoutRequest } from "../fixtures/sign-in";
import { expect, test } from "../fixtures/test-fixtures";

const title = (page: Page, name: string) =>
  page.locator("#main-content").getByRole("heading", { level: 1, name });
const question = (page: Page) => title(page, "When were you born?");
const tabBar = (page: Page) => page.getByRole("navigation", { name: "Main navigation" });
const bell = (page: Page) => page.getByRole("button", { name: "Notifications" });

async function expectOnlySignOutAround(page: Page) {
  await accountMenu(page).click();
  await expect(page.getByRole("menuitem")).toHaveText(["Sign Out"]);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menuitem")).toHaveCount(0);
  await expect(tabBar(page)).toBeHidden();
  await expect(bell(page)).toBeHidden();
  await expect(page.getByRole("link", { name: "Create Game" })).toBeHidden();
}

test("[CRITICAL] a new person answers one question and gets the page they wanted, with everything around it", async ({
  authenticatedPage: page,
  next,
}) => {
  const live = await serveLiveEvents(page);
  answerGames(next);
  const sent = letTheAnswerDecide(next, AccountState.ACTIVE);

  await page.goto("/en/games");
  await expect(question(page)).toBeVisible();
  await expectOnlySignOutAround(page);

  await enterBirthDate(page, "March", "3", "1990");
  await expect(page.getByText(/^March 3, 1990\. You are \d+\.$/)).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();

  await expect(title(page, "Games")).toBeVisible();
  await expect(title(page, "Games")).toBeFocused();
  await expect(page).toHaveURL(/\/en\/games$/);
  expect(sent).toEqual(["1990-03-03"]);
  await expect(tabBar(page)).toBeVisible();
  await expect(tabBar(page).getByRole("link", { name: "Profile" })).toHaveAttribute(
    "href",
    /\/user\/testuser$/,
  );
  await expect(bell(page)).toBeVisible();
  await live.subscription(NotificationEventsDocument);
});

test("[CRITICAL] somebody under 18 reads why, and OK signs them out and leads home", async ({
  page,
  context,
  next,
}) => {
  await setAuthCookies(context, "a-session-this-test-ends");
  letKeycloakAnswer(next);
  answerGames(next);
  letTheAnswerDecide(next, AccountState.SIGN_IN_ENDED);
  const thisYear = String(new Date().getUTCFullYear());

  await page.goto("/en");
  await enterBirthDate(page, "January", "1", thisYear);
  await page.getByRole("button", { name: "Continue" }).click();

  await expect(
    title(page, "You need to be 18 to have an account. We are deleting what you entered."),
  ).toBeFocused();
  const logout = logoutRequest(page);
  await page.getByRole("button", { name: "OK" }).click();
  await logout;
  await expect(title(page, "Where Friends Come to Play")).toBeVisible();
  await expect(signInInTheBar(page)).toBeVisible();
  await expect(page).toHaveURL(/\/en\/?$/);
});

test("nothing that was entered is lost when something went wrong", async ({
  authenticatedPage: page,
  next,
}) => {
  answerAccountState(next, () => AccountState.NEEDS_BIRTH_DATE);
  next.onFetch(answer(OpenAccountDocument, () => new Response(null, { status: 500 })));

  await page.goto("/en");
  await enterBirthDate(page, "March", "3", "1990");
  await page.getByRole("button", { name: "Continue" }).click();

  await expect(page.getByText("Something went wrong. Try again.")).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Month" })).toHaveText(/March/);
  await expect(page.getByRole("textbox", { name: "Day" })).toHaveValue("3");
  await expect(page.getByRole("textbox", { name: "Year" })).toHaveValue("1990");
});

test("the tab bar is not drawn beside the question before the page runs its scripts", async ({
  authenticatedPage: page,
  next,
}) => {
  answerAccountState(next, () => AccountState.NEEDS_BIRTH_DATE);
  await page.route(/\/_next\/static\/.*\.js/, (route) => route.abort());

  await page.goto("/en/chat");

  await expect(question(page)).toBeVisible();
  await expect(tabBar(page)).toBeHidden();
});

test("a sign-in that has ended says so in place of a settings page, without its menu", async ({
  authenticatedPage: page,
  next,
}) => {
  answerAccountState(next, () => AccountState.SIGN_IN_ENDED);

  await page.goto("/en/settings/privacy");

  await expect(title(page, "This sign-in is being deleted.")).toBeVisible();
  await expect(page.getByRole("button", { name: "OK" })).toBeVisible();
  await expect(settingsNav(page)).toBeHidden();
  await expectOnlySignOutAround(page);
});

test("a state that cannot be read says that the page couldn't load, and Try again brings the page", async ({
  authenticatedPage: page,
  next,
}) => {
  let isDown = true;
  answerFeed(next);
  next.onFetch(
    answer(MyAccountDocument, () =>
      isDown
        ? new Response(null, { status: 500 })
        : { data: { myAccount: { state: AccountState.ACTIVE } } },
    ),
  );

  await page.goto("/en");
  await expect(title(page, "This page couldn't load.")).toBeVisible();
  await expect(question(page)).toHaveCount(0);

  isDown = false;
  await page.getByRole("button", { name: "Try again" }).click();

  await expect(title(page, "Activity Feed")).toBeVisible();
});
