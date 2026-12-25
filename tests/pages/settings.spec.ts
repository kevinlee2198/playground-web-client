import {
  UpdateUserPreferencesDocument,
  UserPreferencesDocument,
} from "@/app/[locale]/settings/settings.generated";
import type { ProfileVisibility } from "@/graphql/enums.generated";
import { accountMenu, signInInTheBar } from "../fixtures/app-bar";
import { answer } from "../fixtures/graphql-mock";
import { waitUntilLive } from "../fixtures/live-control";
import { mockPreferencesResponse } from "../fixtures/mock-data/preferences";
import { settingsNav } from "../fixtures/settings-nav";
import { expectSignInState, openWithoutSession } from "../fixtures/sign-in-state";
import { test, expect } from "../fixtures/test-fixtures";
import { answerPrivacyLists, answerPrivacyPage } from "../fixtures/settings-answers";

test.describe("Settings Pages", () => {
  test("[CRITICAL] unauthenticated: asks to sign in, at the same address", async ({
    unauthenticatedPage,
  }) => {
    await openWithoutSession(unauthenticatedPage, "/en/settings/display");
    await expect(settingsNav(unauthenticatedPage)).toBeHidden();
  });

  test("[CRITICAL] /settings redirects to /settings/display", async ({
    authenticatedPage,
  }) => {
    await authenticatedPage.goto("/en/settings");
    await expect(authenticatedPage).toHaveURL(/\/en\/settings\/display/);
  });

  test("unauthenticated: /settings asks to sign in at /settings/display", async ({
    unauthenticatedPage,
  }) => {
    await unauthenticatedPage.goto("/en/settings");
    await expectSignInState(unauthenticatedPage, "/en/settings/display");
  });

  test("a visitor never sees the settings' navigation", async ({ unauthenticatedPage }) => {
    await unauthenticatedPage.addInitScript(() => {
      const look = () => {
        const nav = document.querySelector('nav[aria-label="Settings"]');
        if (nav?.getClientRects().length) document.documentElement.dataset.navSeen = "";
        requestAnimationFrame(look);
      };
      look();
    });

    await unauthenticatedPage.goto("/en/settings/display");

    await expectSignInState(unauthenticatedPage, "/en/settings/display");
    await expect(settingsNav(unauthenticatedPage)).toHaveCount(1);
    await expect(unauthenticatedPage.locator("html")).not.toHaveAttribute("data-nav-seen");
    await expect(unauthenticatedPage.locator("body")).toBeFocused();
  });

  test("a person sees the navigation and the skeleton before the form", async ({
    authenticatedPage,
    next,
  }) => {
    const held = Promise.withResolvers<void>();
    answerPrivacyPage(next);
    next.onFetch(async () => {
      await held.promise;
      return undefined;
    });
    const skeleton = authenticatedPage.getByRole("status", { name: "Loading settings" });

    await authenticatedPage.goto("/en/settings/privacy", { waitUntil: "commit" });
    await expect(skeleton).toBeVisible();
    await expect(settingsNav(authenticatedPage)).toBeVisible();
    await expect(authenticatedPage.getByText("Profile visibility")).toHaveCount(0);

    held.resolve();
    await expect(authenticatedPage.getByText("Profile visibility")).toBeVisible();
    await expect(skeleton).toHaveCount(0);
  });

  test("a link inside the settings after the session has ended takes the navigation away", async ({
    authenticatedPage,
    context,
  }) => {
    await authenticatedPage.goto("/en/settings/display");
    await expect(authenticatedPage.getByRole("heading", { name: "Display" })).toBeVisible();
    await authenticatedPage.waitForLoadState("networkidle");
    await context.clearCookies();

    const link = settingsNav(authenticatedPage).getByRole("link", { name: "Privacy" });
    await link.focus();
    await link.press("Enter");

    await expect(authenticatedPage).toHaveURL(/\/en\/settings\/privacy$/);
    await expectSignInState(authenticatedPage, "/en/settings/privacy");
    await expect(signInInTheBar(authenticatedPage)).toBeVisible();
    await expect(accountMenu(authenticatedPage)).toHaveCount(0);
    await expect(settingsNav(authenticatedPage)).toBeHidden();
    await expect(
      authenticatedPage.getByRole("heading", { name: "Sign in to see this." }),
    ).toBeFocused();
  });

  test("the navigation stays the same element from page to page", async ({
    authenticatedPage,
    next,
  }) => {
    answerPrivacyPage(next);
    await authenticatedPage.goto("/en/settings/display");
    const nav = settingsNav(authenticatedPage);
    await nav.evaluate((element) => element.setAttribute("data-mark", ""));

    const link = nav.getByRole("link", { name: "Privacy" });
    await link.focus();
    await link.press("Enter");

    await expect(authenticatedPage.getByRole("heading", { name: "Privacy" })).toBeVisible();
    await expect(nav).toHaveAttribute("data-mark");
    await expect(link).toBeFocused();
  });

  test("sidebar navigation renders all categories", async ({
    authenticatedPage,
  }) => {
    await authenticatedPage.goto("/en/settings/display");
    const nav = authenticatedPage.locator('nav[aria-label="Settings"]');
    await expect(nav).toBeVisible();
    await expect(nav.getByRole("link")).toHaveText(["Display", "Privacy"]);
  });

  test("sidebar highlights active page", async ({
    authenticatedPage,
  }) => {
    await authenticatedPage.goto("/en/settings/display");
    const displayLink = authenticatedPage.locator(
      'nav[aria-label="Settings"] a[aria-current="page"]',
    );
    await expect(displayLink).toContainText("Display");
  });

  test("display page renders theme and language selects", async ({
    authenticatedPage,
  }) => {
    await authenticatedPage.goto("/en/settings/display");
    await expect(
      authenticatedPage.getByRole("heading", { name: "Display" }),
    ).toBeVisible();
    await expect(authenticatedPage.getByText("Theme")).toBeVisible();
    await expect(authenticatedPage.getByText("Language")).toBeVisible();
  });

  test("privacy page renders all three sections", async ({
    authenticatedPage,
    next,
  }) => {
    answerPrivacyPage(next);
    await authenticatedPage.goto("/en/settings/privacy");
    await expect(
      authenticatedPage.getByRole("heading", { name: "Privacy" }),
    ).toBeVisible();
    await expect(authenticatedPage.getByText("Profile visibility")).toBeVisible();
    await expect(authenticatedPage.getByText("Visibility controls")).toBeVisible();
    await expect(
      authenticatedPage.getByRole("heading", { name: "Blocked users" }),
    ).toBeVisible();
  });

  test("a visibility chosen in the select is saved without a Save button", async ({
    authenticatedPage,
    next,
  }) => {
    let profileVisibility: ProfileVisibility = "PUBLIC";
    const inputs: unknown[] = [];
    answerPrivacyLists(next);
    next.onFetch(answer(UserPreferencesDocument, () => mockPreferencesResponse({ profileVisibility })));
    next.onFetch(
      answer(UpdateUserPreferencesDocument, ({ input }) => {
        inputs.push(input);
        profileVisibility = "PRIVATE";
        return {
          data: { updateUserPreferences: { __typename: "UpdateUserPreferencesResponse" as const } },
        };
      }),
    );
    await authenticatedPage.goto("/en/settings/privacy");
    const visibility = authenticatedPage.getByRole("combobox", { name: "Profile visibility" });
    await waitUntilLive(visibility);
    await expect(authenticatedPage.getByRole("button", { name: "Save changes" })).toHaveCount(0);

    await visibility.click();
    await authenticatedPage.getByRole("option", { name: "Private" }).click();

    await expect(authenticatedPage.getByText("Settings saved")).toBeVisible();
    await expect(visibility).not.toHaveAttribute("aria-readonly");
    await expect(visibility).toContainText("Private");
    await expect(visibility).toBeFocused();
    expect(inputs).toEqual([{ profileVisibility: "PRIVATE" }]);
  });
});
