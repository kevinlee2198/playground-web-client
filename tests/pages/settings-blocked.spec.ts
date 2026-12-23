import { FollowRequestsDocument } from "@/app/[locale]/settings/follow-requests/follow-requests.generated";
import {
  BlockedUsersDocument,
  UserPreferencesDocument,
} from "@/app/[locale]/settings/settings.generated";
import { test, expect } from "../fixtures/test-fixtures";
import { answerPublicHome } from "../fixtures/game-list-answers";
import { answer, answerGraphQL } from "../fixtures/graphql-mock";
import { mockBlockedUser, mockBlockedUsersResponse } from "../fixtures/mock-data/blocked-users";
import { mockFollowRequestsResponse } from "../fixtures/mock-data/follow-requests";
import { mockMeFailureResponse } from "../fixtures/mock-data/me";
import { answerPreferences, answerPrivacyPage } from "../fixtures/settings-answers";

test.describe("Settings: Privacy & Blocked Users", () => {
  test("[CRITICAL] unauthenticated: redirects to /", async ({
    unauthenticatedPage,
    next,
  }) => {
    next.onFetch(answerGraphQL(() => mockMeFailureResponse("FORBIDDEN")));
    next.onFetch(answer(UserPreferencesDocument, () => ({ data: null }), { optional: true }));
    next.onFetch(answer(BlockedUsersDocument, () => ({ data: null }), { optional: true }));
    answerPublicHome(next);
    await unauthenticatedPage.goto("/en/settings/privacy");
    await expect(unauthenticatedPage).toHaveURL(/\/en\/?$/);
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
    next.onFetch(
      answer(FollowRequestsDocument, () => mockFollowRequestsResponse(), { optional: true }),
    );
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
