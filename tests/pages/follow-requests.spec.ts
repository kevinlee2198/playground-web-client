import { test, expect, withMeGuard, withMeGuardMap } from "../fixtures/test-fixtures";
import { answerProfileGames } from "../fixtures/game-list-answers";
import { FollowRequestsDocument } from "@/app/[locale]/settings/follow-requests/follow-requests.generated";
import { answer } from "../fixtures/graphql-mock";
import { mockUserResponse } from "../fixtures/mock-data/user";
import {
  mockFollowRequest,
  mockFollowRequestSentResponse,
  mockFollowUserResponse,
  mockFollowRequestsResponse,
  mockApproveFollowRequestResponse,
  mockDeclineFollowRequestResponse,
  mockCancelFollowRequestResponse,
} from "../fixtures/mock-data/follow-requests";
import { answerPrivacyPage } from "../fixtures/settings-answers";

const answerOneRequest = () =>
  answer(FollowRequestsDocument, () => mockFollowRequestsResponse([mockFollowRequest()]));

test.describe("Follow Requests", () => {

  test("[CRITICAL] follow button shows Requested for private profile", async ({
    authenticatedPage,
    next,
  }) => {
    next.onFetch(
      withMeGuardMap({
        user: mockUserResponse({
          profileVisibility: "PRIVATE",
          viewerFollowsUser: false,
          viewerSentFollowRequest: { id: "req-1" },
        }),
        followUser: mockFollowRequestSentResponse(),
      }),
    );

    await authenticatedPage.goto("/en/user/otheruser");
    const button = authenticatedPage.getByRole("button", { name: /cancel follow request/i });
    await expect(button).toBeVisible();
    await expect(button).toHaveText("Requested");
  });

  test("follow button transitions to Requested when following private profile", async ({
    authenticatedPage,
    next,
  }) => {
    next.onFetch(
      withMeGuardMap({
        user: mockUserResponse({
          profileVisibility: "PRIVATE",
          viewerFollowsUser: false,
          viewerSentFollowRequest: null,
        }),
        followUser: mockFollowRequestSentResponse(),
      }),
    );

    await authenticatedPage.goto("/en/user/otheruser");

    const followBtn = authenticatedPage.getByRole("button", { name: /follow other user/i });
    await expect(followBtn).toBeVisible();
    await followBtn.click();

    await expect(authenticatedPage.getByRole("button", { name: /cancel follow request/i })).toBeVisible({ timeout: 10000 });
  });

  test("follow button transitions to Following for public profile", async ({
    authenticatedPage,
    next,
  }) => {
    next.onFetch(
      withMeGuardMap({
        user: mockUserResponse({
          viewerFollowsUser: false,
          viewerSentFollowRequest: null,
        }),
        followUser: mockFollowUserResponse(),
      }),
    );

    answerProfileGames(next);
    await authenticatedPage.goto("/en/user/otheruser");

    const followBtn = authenticatedPage.getByRole("button", { name: /follow other user/i });
    await expect(followBtn).toBeVisible();
    await followBtn.click();

    await expect(authenticatedPage.getByRole("button", { name: /unfollow other user/i })).toBeVisible({ timeout: 10000 });
  });

  test("cancel follow request returns to Follow state", async ({
    authenticatedPage,
    next,
  }) => {
    next.onFetch(
      withMeGuardMap({
        user: mockUserResponse({
          viewerFollowsUser: false,
          viewerSentFollowRequest: { id: "req-1" },
        }),
        cancelFollowRequest: mockCancelFollowRequestResponse(),
      }),
    );

    answerProfileGames(next);
    await authenticatedPage.goto("/en/user/otheruser");

    const requestedBtn = authenticatedPage.getByRole("button", { name: /cancel follow request/i });
    await expect(requestedBtn).toBeVisible();
    await requestedBtn.click();

    await expect(authenticatedPage.getByRole("button", { name: /follow other user/i })).toBeVisible({ timeout: 10000 });
  });

  test("[CRITICAL] private profile with pending request shows lock", async ({
    authenticatedPage,
    next,
  }) => {
    next.onFetch(
      withMeGuard(() => mockUserResponse({
        profileVisibility: "PRIVATE",
        viewerFollowsUser: false,
        viewerSentFollowRequest: { id: "req-1" },
      })),
    );

    await authenticatedPage.goto("/en/user/otheruser");
    await expect(authenticatedPage.getByText(/this account is private/i)).toBeVisible();
    await expect(authenticatedPage.getByRole("button", { name: /cancel follow request/i })).toBeVisible();
  });

  test("[CRITICAL] settings privacy page shows follow requests section", async ({
    authenticatedPage,
    next,
  }) => {
    answerPrivacyPage(next);
    next.onFetch(answerOneRequest());

    await authenticatedPage.goto("/en/settings/privacy");
    await expect(authenticatedPage.getByRole("heading", { name: /follow requests/i })).toBeVisible();
    await expect(authenticatedPage.getByText("Requester User")).toBeVisible({ timeout: 10000 });
    await expect(authenticatedPage.getByRole("button", { name: /approve/i }).first()).toBeVisible();
    await expect(authenticatedPage.getByRole("button", { name: /decline/i }).first()).toBeVisible();
  });

  test("settings: empty follow requests shows empty state", async ({
    authenticatedPage,
    next,
  }) => {
    answerPrivacyPage(next);
    await authenticatedPage.goto("/en/settings/privacy");
    await expect(authenticatedPage.getByText(/no pending follow requests/i)).toBeVisible({ timeout: 10000 });
  });

  test("settings: approve removes request from list", async ({
    authenticatedPage,
    next,
  }) => {
    answerPrivacyPage(next);
    next.onFetch(answerOneRequest());
    next.onFetch(withMeGuardMap({ approveFollowRequest: mockApproveFollowRequestResponse() }));

    await authenticatedPage.goto("/en/settings/privacy");
    await expect(authenticatedPage.getByText("Requester User")).toBeVisible({ timeout: 10000 });

    await authenticatedPage.getByRole("button", { name: /approve/i }).first().click();

    await expect(authenticatedPage.getByText("Requester User")).not.toBeVisible({ timeout: 10000 });
  });

  test("settings: decline removes request from list", async ({
    authenticatedPage,
    next,
  }) => {
    answerPrivacyPage(next);
    next.onFetch(answerOneRequest());
    next.onFetch(withMeGuardMap({ declineFollowRequest: mockDeclineFollowRequestResponse() }));

    await authenticatedPage.goto("/en/settings/privacy");
    await expect(authenticatedPage.getByText("Requester User")).toBeVisible({ timeout: 10000 });

    await authenticatedPage.getByRole("button", { name: /decline/i }).first().click();

    await expect(authenticatedPage.getByText("Requester User")).not.toBeVisible({ timeout: 10000 });
  });

  test.describe("on a screen taller than the list", () => {
    test.use({ viewport: { width: 1280, height: 3000 } });

    test("settings: loads every page without scrolling, each page once", async ({
      authenticatedPage,
      next,
    }) => {
      const askedAfter: (string | null)[] = [];
      answerPrivacyPage(next);
      next.onFetch(
        answer(FollowRequestsDocument, (variables) => {
          const after = variables.after ?? null;
          askedAfter.push(after);
          const page = after ? Number(after.slice("page-".length)) + 1 : 0;
          const isLast = page === 2;
          return {
            data: {
              followRequests: {
                edges: [
                  {
                    cursor: `request-${page}`,
                    node: mockFollowRequest({
                      id: `follow-req-${page}`,
                      requester: {
                        id: `requester-${page}`,
                        username: `requester${page}`,
                        displayName: `Requester ${page}`,
                        profilePicture: null,
                      },
                    }),
                  },
                ],
                pageInfo: { hasNextPage: !isLast, endCursor: isLast ? null : `page-${page}` },
              },
            },
          };
        }),
      );

      await authenticatedPage.goto("/en/settings/privacy");

      await expect(authenticatedPage.getByText("Requester 2")).toBeVisible({ timeout: 10000 });
      await expect(authenticatedPage.getByText("Requester 0")).toBeVisible();
      await expect(authenticatedPage.getByText("Requester 1")).toBeVisible();
      expect(askedAfter).toEqual([null, "page-0", "page-1"]);
    });
  });
});
