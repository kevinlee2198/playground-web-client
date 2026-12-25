import type { Page } from "@playwright/test";
import type { NextFixture } from "next/experimental/testmode/playwright";
import {
  BlockedUsersDocument,
  type BlockedUsersQueryVariables,
} from "@/app/api/read/blocked-users/blocked-users.generated";
import { FollowRequestsDocument } from "@/app/api/read/follow-requests/follow-requests.generated";
import { waitUntilLive } from "../fixtures/live-control";
import { settingsNav } from "../fixtures/settings-nav";
import { openWithoutSession } from "../fixtures/sign-in-state";
import { test, expect } from "../fixtures/test-fixtures";
import { answer, answerGraphQL } from "../fixtures/graphql-mock";
import { mockBlockedUser, mockBlockedUsersResponse } from "../fixtures/mock-data/blocked-users";
import { buildConnection } from "../fixtures/mock-data/connection";
import { mockFollowRequestsResponse } from "../fixtures/mock-data/follow-requests";
import { answerPreferences, answerPrivacyPage } from "../fixtures/settings-answers";

function answerTwoPages(next: NextFixture, firstPageSize: number) {
  const asked: BlockedUsersQueryVariables[] = [];
  const unblocked: string[] = [];
  const people = Array.from({ length: firstPageSize + 1 }, (_, i) =>
    mockBlockedUser({ id: `blocked-${i + 1}`, displayName: `Blocked ${i + 1}` }),
  );
  answerPreferences(next);
  next.onFetch(answer(FollowRequestsDocument, () => mockFollowRequestsResponse()));
  next.onFetch(
    answer(BlockedUsersDocument, (variables) => {
      asked.push(variables);
      if (variables.after) return mockBlockedUsersResponse(people.slice(firstPageSize));
      return {
        data: {
          blockedUsers: {
            ...buildConnection(people.slice(0, firstPageSize)),
            pageInfo: { hasNextPage: true, endCursor: "end-of-first-page" },
          },
        },
      };
    }),
  );
  next.onFetch(
    answerGraphQL(({ field, query }) => {
      if (field !== "unblockUser") return undefined;
      unblocked.push(query);
      return {
        data: { unblockUser: { __typename: "UnblockUserResponse", userId: "unblocked" } },
      };
    }),
  );
  return { asked, unblocked };
}

function blockedPerson(page: Page, name: string) {
  const row = page.getByRole("listitem").filter({ has: page.getByText(name, { exact: true }) });
  return { row, unblock: row.getByRole("button", { name: "Unblock" }) };
}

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

  test("a second person is unblocked although the page was left before that was sent", async ({
    authenticatedPage,
    next,
  }) => {
    const finishFirst = Promise.withResolvers<void>();
    const unblocked: string[] = [];
    answerPrivacyPage(next, [
      mockBlockedUser({ id: "blocked-1", displayName: "First Person" }),
      mockBlockedUser({ id: "blocked-2", displayName: "Second Person" }),
    ]);
    next.onFetch(
      answerGraphQL(async ({ field, query }) => {
        if (field !== "unblockUser") return undefined;
        const userId = query.includes("blocked-1") ? "blocked-1" : "blocked-2";
        unblocked.push(userId);
        if (userId === "blocked-1") await finishFirst.promise;
        return { data: { unblockUser: { __typename: "UnblockUserResponse", userId } } };
      }),
    );
    const sentFrom: string[] = [];
    authenticatedPage.on("request", (request) => {
      if ("next-action" in request.headers()) sentFrom.push(new URL(request.url()).pathname);
    });
    await authenticatedPage.goto("/en/settings/privacy");
    const unblock = authenticatedPage.getByRole("button", { name: "Unblock" });
    await waitUntilLive(unblock.first());

    await unblock.first().click();
    await expect.poll(() => unblocked).toEqual(["blocked-1"]);
    await unblock.last().click();
    await expect(unblock.last()).toBeDisabled();
    await authenticatedPage
      .getByRole("navigation", { name: "Footer" })
      .getByRole("link", { name: "About" })
      .press("Enter");
    await expect.poll(() => sentFrom).toEqual(["/en/settings/privacy", "/en/resource/about"]);
    finishFirst.resolve();

    await expect(
      authenticatedPage.getByRole("heading", { name: "Where Friends Come to Play" }),
    ).toBeVisible();
    await expect(authenticatedPage.locator('[data-slot="toast"]')).toHaveText([
      "User unblocked",
      "User unblocked",
    ]);
    expect(unblocked).toEqual(["blocked-1", "blocked-2"]);
  });

  test("a person who blocked more than 50 people reaches and unblocks the fifty-first", async ({
    authenticatedPage,
    next,
  }) => {
    const { asked, unblocked } = answerTwoPages(next, 50);
    await authenticatedPage.goto("/en/settings/privacy");
    const fiftieth = blockedPerson(authenticatedPage, "Blocked 50");
    const fiftyFirst = blockedPerson(authenticatedPage, "Blocked 51");
    await waitUntilLive(fiftieth.unblock);
    await expect(fiftyFirst.row).toHaveCount(0);

    await fiftieth.row.scrollIntoViewIfNeeded();
    await fiftyFirst.unblock.click();

    await expect(authenticatedPage.getByText("User unblocked")).toBeVisible();
    await expect(fiftyFirst.row).toHaveCount(0);
    await expect(fiftieth.row).toBeVisible();
    expect(asked).toEqual([{}, { after: "end-of-first-page" }]);
    expect(unblocked).toEqual([expect.stringContaining("blocked-51")]);
  });

  test("the next page comes when the rows above it have been unblocked", async ({
    authenticatedPage,
    next,
  }) => {
    const { asked } = answerTwoPages(next, 12);
    await authenticatedPage.goto("/en/settings/privacy");
    await waitUntilLive(blockedPerson(authenticatedPage, "Blocked 1").unblock);
    await authenticatedPage.waitForLoadState("networkidle");
    expect(asked).toEqual([{}]);

    for (let i = 1; i <= 12; i++) {
      const { row, unblock } = blockedPerson(authenticatedPage, `Blocked ${i}`);
      await unblock.click();
      await expect(row).toHaveCount(0);
    }

    await expect(blockedPerson(authenticatedPage, "Blocked 13").row).toBeVisible();
    await expect(authenticatedPage.getByText(/haven't blocked anyone/i)).toHaveCount(0);
    expect(asked).toEqual([{}, { after: "end-of-first-page" }]);
  });
});
