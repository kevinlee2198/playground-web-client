import { FollowRequestsDocument } from "@/app/[locale]/settings/follow-requests/follow-requests.generated";
import {
  BlockedUsersDocument,
  UserPreferencesDocument,
} from "@/app/[locale]/settings/settings.generated";
import { test, expect } from "../fixtures/test-fixtures";
import { answer, answerGraphQL } from "../fixtures/graphql-mock";
import { mockBlockedUser } from "../fixtures/mock-data/blocked-users";
import { mockFollowRequestsResponse } from "../fixtures/mock-data/follow-requests";
import { answerPreferences, answerPrivacyPage } from "../fixtures/settings-answers";

test.describe("Settings: Privacy & Blocked Users", () => {
  test("[CRITICAL] unauthenticated: redirects to /", async ({
    unauthenticatedPage,
    next,
  }) => {
    next.onFetch(answerGraphQL(() => ({ data: { me: null } })));
    next.onFetch(answer(UserPreferencesDocument, () => ({ data: null }), { optional: true }));
    next.onFetch(answer(BlockedUsersDocument, () => ({ data: null }), { optional: true }));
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

  test("authenticated: says so when blocked users fail to load", async ({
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
  });
});
