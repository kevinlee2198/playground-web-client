import { FollowRequestsDocument } from "@/app/api/read/follow-requests/follow-requests.generated";
import { BlockedUsersDocument } from "@/app/[locale]/settings/settings.generated";
import { waitUntilLive } from "../fixtures/live-control";
import { settingsNav } from "../fixtures/settings-nav";
import { openWithoutSession } from "../fixtures/sign-in-state";
import { test, expect } from "../fixtures/test-fixtures";
import { answer } from "../fixtures/graphql-mock";
import { mockBlockedUser, mockBlockedUsersResponse } from "../fixtures/mock-data/blocked-users";
import { mockFollowRequestsResponse } from "../fixtures/mock-data/follow-requests";
import { answerPreferences, answerPrivacyPage } from "../fixtures/settings-answers";

test.describe("Settings: Privacy & Blocked Users", () => {
  test("[CRITICAL] unauthenticated: asks to sign in, at the same address", async ({
    unauthenticatedPage,
  }) => {
    await openWithoutSession(unauthenticatedPage, "/en/settings/privacy");
    await expect(settingsNav(unauthenticatedPage)).toBeHidden();
  });

  test("[CRITICAL] authenticated: renders privacy heading", async ({
    authenticatedPage,
    next,
  }) => {
    answerPrivacyPage(next);
    await authenticatedPage.goto("/en/settings/privacy");
    await expect(
      authenticatedPage.getByRole("heading", { name: "Privacy" }),
    ).toBeVisible();
  });

  test("authenticated: renders blocked users section", async ({
    authenticatedPage,
    next,
  }) => {
    answerPrivacyPage(next);
    await authenticatedPage.goto("/en/settings/privacy");
    await expect(
      authenticatedPage.getByRole("heading", { name: "Blocked users" }),
    ).toBeVisible();
    await expect(
      authenticatedPage.getByText(/won't be able to see your profile/i),
    ).toBeVisible();
  });

  test("authenticated: empty blocked users list", async ({
    authenticatedPage,
    next,
  }) => {
    answerPrivacyPage(next);
    await authenticatedPage.goto("/en/settings/privacy");
    await expect(
      authenticatedPage.getByText(/haven't blocked anyone/i),
    ).toBeVisible();
  });

  test("authenticated: blocked users list renders with unblock buttons", async ({
    authenticatedPage,
    next,
  }) => {
    answerPrivacyPage(next, [mockBlockedUser()]);
    await authenticatedPage.goto("/en/settings/privacy");
    await expect(authenticatedPage.getByText("Blocked User", { exact: true })).toBeVisible();
    await expect(
      authenticatedPage.getByRole("button", { name: /unblock/i }),
    ).toBeVisible();
  });

  test("authenticated: says so when blocked users fail to load, and tries again from the keyboard", async ({
    authenticatedPage,
    next,
  }) => {
    answerPreferences(next);
    next.onFetch(answer(BlockedUsersDocument, () => ({ data: null })));
    next.onFetch(answer(FollowRequestsDocument, () => mockFollowRequestsResponse()));
    await authenticatedPage.goto("/en/settings/privacy");
    await expect(authenticatedPage.getByText("Something went wrong")).toBeVisible();
    await expect(authenticatedPage.getByText(/haven't blocked anyone/i)).toHaveCount(0);
    await expect(authenticatedPage.getByText("No pending follow requests")).toBeVisible();

    const retry = authenticatedPage.getByRole("button", { name: "Try again" });
    const failure = authenticatedPage.getByRole("alert").filter({ hasText: "Something went wrong" });
    const held = Promise.withResolvers<void>();
    next.onFetch(async () => {
      await held.promise;
      return undefined;
    });
    await waitUntilLive(retry);
    await retry.press("Enter");
    await expect(retry).toHaveAttribute("aria-busy", "true");
    await expect(retry).toBeFocused();
    await expect(failure).toHaveCount(0);
    held.resolve();
    await expect(failure).toBeVisible();
    await expect(retry).toHaveAttribute("aria-busy", "false");

    next.onFetch(
      answer(BlockedUsersDocument, () => mockBlockedUsersResponse([mockBlockedUser()])),
    );
    await retry.press("Enter");
    await expect(authenticatedPage.getByText("Blocked User", { exact: true })).toBeVisible();
    await expect(authenticatedPage.getByText("Something went wrong")).toHaveCount(0);
    await expect(authenticatedPage.getByRole("heading", { name: "Blocked users" })).toBeFocused();
  });
});
