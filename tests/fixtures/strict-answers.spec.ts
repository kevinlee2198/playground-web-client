import type { Page } from "@playwright/test";
import {
  UpdateUserPreferencesDocument,
  UserPreferencesDocument,
} from "@/app/[locale]/settings/settings.generated";
import { answer } from "./graphql-mock";
import { mockPreferencesResponse } from "./mock-data/preferences";
import { answerPrivacyLists, answerPrivacyPage } from "./settings-answers";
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

async function openPrivacySettings(page: Page) {
  await page.goto("/en/settings/privacy");
  await expect(page.getByRole("heading", { name: "Privacy" })).toBeVisible();
  await expect(page.getByText("No pending follow requests")).toBeVisible();
}

async function openPrivacySettingsWithoutPreferences(page: Page) {
  await openPrivacySettings(page);
  await expect(
    page.locator("#main-content").getByRole("button", { name: "Try again" }),
  ).toBeVisible();
}

const answerSaving = (options?: { optional: boolean }) =>
  answer(UpdateUserPreferencesDocument, () => new Response(), options);

test("passes when every typed request has an answer and every answer is used", async ({
  authenticatedPage,
  next,
}) => {
  answerPrivacyPage(next);
  await openPrivacySettings(authenticatedPage);
});

test("passes with an unused answer marked optional", async ({ authenticatedPage, next }) => {
  answerPrivacyPage(next);
  next.onFetch(answerSaving({ optional: true }));
  await openPrivacySettings(authenticatedPage);
});

test("gives the newest answer for the same operation", async ({ authenticatedPage, next }) => {
  answerPrivacyLists(next);
  next.onFetch(
    answer(UserPreferencesDocument, () => mockPreferencesResponse(), { optional: true }),
  );
  next.onFetch(
    answer(UserPreferencesDocument, () =>
      mockPreferencesResponse({ profileVisibility: "PRIVATE" }),
    ),
  );
  await openPrivacySettings(authenticatedPage);
  await expect(
    authenticatedPage.locator("#main-content").getByRole("combobox"),
  ).toContainText("Private");
});

test.describe("a typed request nobody answers", () => {
  test.use({ failsWith: "No answer for UserPreferences" });

  test.fail("fails the test, although the app catches the error", async ({
    authenticatedPage,
    next,
  }) => {
    answerPrivacyLists(next);
    await openPrivacySettingsWithoutPreferences(authenticatedPage);
  });
});

test.describe("an answer nobody asks for", () => {
  test.use({ failsWith: "Unused answer for UpdateUserPreferences" });

  test.fail("fails the test", async ({ authenticatedPage, next }) => {
    answerPrivacyPage(next);
    next.onFetch(answerSaving());
    await openPrivacySettings(authenticatedPage);
  });
});

test.describe("an answer that throws", () => {
  test.use({ failsWith: "The answer for UserPreferences threw Error: broken mock" });

  test.fail("fails the test, although the app catches the error", async ({
    authenticatedPage,
    next,
  }) => {
    answerPrivacyLists(next);
    next.onFetch(
      answer(UserPreferencesDocument, () => {
        throw new Error("broken mock");
      }),
    );
    await openPrivacySettingsWithoutPreferences(authenticatedPage);
  });
});
