import type { Page } from "@playwright/test";
import { FollowRequestsDocument } from "@/app/[locale]/settings/follow-requests/follow-requests.generated";
import { UserPreferencesDocument } from "@/app/[locale]/settings/settings.generated";
import { answer } from "./graphql-mock";
import { mockFollowRequestsResponse } from "./mock-data/follow-requests";
import { mockPreferencesResponse } from "./mock-data/preferences";
import { answerPreferences } from "./settings-answers";
import { expect, test as base } from "./test-fixtures";

const test = base.extend<{ failsWith: string | null }>({
  failsWith: [null, { option: true }],
  page: async ({ page, failsWith }, provide, testInfo) => {
    await provide(page);
    if (!failsWith) return;
    const messages = testInfo.errors.map(({ message }) => message);
    if (messages.length !== 1 || !messages[0]?.endsWith(failsWith)) {
      testInfo.expectedStatus = "passed";
      throw new Error(`The test should have failed with "${failsWith}" only`);
    }
  },
});

async function openGamesSettings(page: Page) {
  await page.goto("/en/settings/games");
  await expect(page.getByRole("heading", { name: "Games" })).toBeVisible();
}

async function openGamesSettingsWithoutPreferences(page: Page) {
  await openGamesSettings(page);
  await expect(
    page.locator("#main-content").getByRole("button", { name: "Try again" }),
  ).toBeVisible();
}

const answerFollowRequests = (options?: { optional: boolean }) =>
  answer(FollowRequestsDocument, () => mockFollowRequestsResponse(), options);

test("passes when every typed request has an answer and every answer is used", async ({
  authenticatedPage,
  next,
}) => {
  answerPreferences(next);
  await openGamesSettings(authenticatedPage);
});

test("passes with an unused answer marked optional", async ({ authenticatedPage, next }) => {
  answerPreferences(next);
  next.onFetch(answerFollowRequests({ optional: true }));
  await openGamesSettings(authenticatedPage);
});

test("gives the newest answer for the same operation", async ({ authenticatedPage, next }) => {
  next.onFetch(
    answer(UserPreferencesDocument, () => mockPreferencesResponse(), { optional: true }),
  );
  next.onFetch(
    answer(UserPreferencesDocument, () => mockPreferencesResponse({ preferredSports: ["TENNIS"] })),
  );
  await openGamesSettings(authenticatedPage);
  await expect(authenticatedPage.getByRole("button", { pressed: true })).toHaveText("Tennis");
});

test.describe("a typed request nobody answers", () => {
  test.use({ failsWith: "No answer for UserPreferences" });

  test.fail("fails the test, although the app catches the error", async ({
    authenticatedPage,
  }) => {
    await openGamesSettingsWithoutPreferences(authenticatedPage);
  });
});

test.describe("an answer nobody asks for", () => {
  test.use({ failsWith: "Unused answer for FollowRequests" });

  test.fail("fails the test", async ({ authenticatedPage, next }) => {
    answerPreferences(next);
    next.onFetch(answerFollowRequests());
    await openGamesSettings(authenticatedPage);
  });
});

test.describe("an answer that throws", () => {
  test.use({ failsWith: "The answer for UserPreferences threw Error: broken mock" });

  test.fail("fails the test, although the app catches the error", async ({
    authenticatedPage,
    next,
  }) => {
    next.onFetch(
      answer(UserPreferencesDocument, () => {
        throw new Error("broken mock");
      }),
    );
    await openGamesSettingsWithoutPreferences(authenticatedPage);
  });
});
