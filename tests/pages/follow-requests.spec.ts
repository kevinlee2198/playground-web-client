import { test, expect } from "../fixtures/test-fixtures";
import { answerProfileGames } from "../fixtures/game-list-answers";
import {
  FollowRequestsDocument,
  type FollowRequestsQueryVariables,
} from "@/app/api/read/follow-requests/follow-requests.generated";
import {
  ApproveFollowRequestDocument,
  CancelFollowRequestDocument,
  DeclineFollowRequestDocument,
  FollowUserDocument,
} from "@/components/profile/actions.generated";
import { answer } from "../fixtures/graphql-mock";
import {
  mockFollowRequest,
  mockFollowRequestsResponse,
} from "../fixtures/mock-data/follow-requests";
import {
  answerBlockedUsers,
  answerPreferences,
  answerPrivacyPage,
} from "../fixtures/settings-answers";
import { waitUntilLive } from "../fixtures/live-control";
import { answerProfile } from "../fixtures/profile-answers";
import { settingsNav } from "../fixtures/settings-nav";

test.describe("Follow Requests", () => {

  test("[CRITICAL] follow button shows Requested for private profile", async ({
    authenticatedPage,
    next,
  }) => {
    answerProfile(next, {
      profileVisible: false,
      gameHistoryVisible: false,
      viewerFollowsUser: false,
      viewerSentFollowRequest: { id: "req-1" },
    });

    await authenticatedPage.goto("/en/user/otheruser");
    const button = authenticatedPage.getByRole("button", { name: /cancel follow request/i });
    await expect(button).toBeVisible();
    await expect(button).toHaveText("Requested");
  });

  test("follow button transitions to Requested when following private profile", async ({
    authenticatedPage,
    next,
  }) => {
    const hidden = { profileVisible: false, gameHistoryVisible: false, viewerFollowsUser: false };
    answerProfile(next, hidden);
    next.onFetch(
      answer(FollowUserDocument, () => {
        const followRequest = { id: "req-new" };
        answerProfile(next, { ...hidden, viewerSentFollowRequest: followRequest });
        return {
          data: { followUser: { __typename: "FollowRequestSentResponse" as const, followRequest } },
        };
      }),
    );

    await authenticatedPage.goto("/en/user/otheruser");

    const followBtn = authenticatedPage.getByRole("button", { name: /follow other user/i });
    await expect(followBtn).toBeVisible();
    await followBtn.click();

    await expect(authenticatedPage.getByRole("button", { name: /cancel follow request/i })).toBeEnabled({ timeout: 10000 });
  });

  test("cancel follow request returns to Follow state", async ({
    authenticatedPage,
    next,
  }) => {
    answerProfile(next, { viewerFollowsUser: false, viewerSentFollowRequest: { id: "req-1" } });
    next.onFetch(
      answer(CancelFollowRequestDocument, ({ input }) => {
        expect(input).toEqual({ requestId: "req-1" });
        answerProfile(next, { viewerFollowsUser: false });
        return {
          data: { cancelFollowRequest: { __typename: "CancelFollowRequestResponse" as const } },
        };
      }),
    );

    answerProfileGames(next);
    await authenticatedPage.goto("/en/user/otheruser");

    const requestedBtn = authenticatedPage.getByRole("button", { name: /cancel follow request/i });
    await expect(requestedBtn).toBeVisible();
    await requestedBtn.click();

    await expect(authenticatedPage.getByRole("button", { name: /follow other user/i })).toBeEnabled({ timeout: 10000 });
  });

  test("[CRITICAL] private profile with pending request shows lock", async ({
    authenticatedPage,
    next,
  }) => {
    answerProfile(next, {
      profileVisible: false,
      gameHistoryVisible: false,
      viewerFollowsUser: false,
      viewerSentFollowRequest: { id: "req-1" },
    });

    await authenticatedPage.goto("/en/user/otheruser");
    await expect(authenticatedPage.getByText(/this account is private/i)).toBeVisible();
    await expect(authenticatedPage.getByRole("button", { name: /cancel follow request/i })).toBeVisible();
  });

  test("[CRITICAL] settings privacy page shows follow requests section", async ({
    authenticatedPage,
    next,
  }) => {
    answerPreferences(next);
    answerBlockedUsers(next);
    next.onFetch(
      answer(FollowRequestsDocument, () => mockFollowRequestsResponse([mockFollowRequest()])),
    );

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

  for (const { name, answerWith } of [
    {
      name: "Approve",
      answerWith: (decide: () => void) =>
        answer(ApproveFollowRequestDocument, ({ input }) => {
          expect(input).toEqual({ requestId: "follow-req-1" });
          decide();
          return {
            data: { approveFollowRequest: { __typename: "ApproveFollowRequestResponse" as const } },
          };
        }),
    },
    {
      name: "Decline",
      answerWith: (decide: () => void) =>
        answer(DeclineFollowRequestDocument, ({ input }) => {
          expect(input).toEqual({ requestId: "follow-req-1" });
          decide();
          return {
            data: { declineFollowRequest: { __typename: "DeclineFollowRequestResponse" as const } },
          };
        }),
    },
  ]) {
    test(`settings: ${name} removes the request, and it does not come back with the Back button`, async ({
      authenticatedPage,
      next,
    }) => {
      let decided = false;
      answerPreferences(next);
      answerBlockedUsers(next);
      next.onFetch(
        answer(FollowRequestsDocument, () =>
          mockFollowRequestsResponse(decided ? [] : [mockFollowRequest()]),
        ),
      );
      next.onFetch(
        answerWith(() => {
          decided = true;
        }),
      );
      const requester = authenticatedPage.getByText("Requester User");

      await authenticatedPage.goto("/en/settings/privacy");
      const decide = authenticatedPage.getByRole("button", { name: `${name} Requester User` });
      await waitUntilLive(decide);
      await decide.click();
      await expect(authenticatedPage.getByText("No pending follow requests")).toBeVisible();
      await expect(requester).toHaveCount(0);

      await settingsNav(authenticatedPage).getByRole("link", { name: "Display" }).click();
      await expect(authenticatedPage.getByRole("heading", { name: "Display" })).toBeVisible();
      await authenticatedPage.goBack();

      await expect(
        authenticatedPage.getByRole("heading", { name: "Follow Requests" }),
      ).toBeVisible();
      await expect(requester).toHaveCount(0);
    });
  }

  test("settings: a request withdrawn meanwhile goes with one sentence, and the keyboard is at the next one", async ({
    authenticatedPage,
    next,
  }) => {
    const first = mockFollowRequest();
    const second = mockFollowRequest({
      id: "follow-req-2",
      requester: { ...first.requester, id: "requester-2", displayName: "Second Person" },
    });
    let requests = [first, second];
    answerPreferences(next);
    answerBlockedUsers(next);
    next.onFetch(answer(FollowRequestsDocument, () => mockFollowRequestsResponse(requests)));
    next.onFetch(
      answer(DeclineFollowRequestDocument, () => {
        requests = [second];
        return {
          data: {
            declineFollowRequest: { __typename: "RefusedError" as const, reference: "reference-1" },
          },
        };
      }),
    );
    await authenticatedPage.goto("/en/settings/privacy");
    const decline = authenticatedPage.getByRole("button", { name: "Decline Requester User" });
    await waitUntilLive(decline);

    await decline.press("Enter");

    await expect(authenticatedPage.getByText("Requester User")).toHaveCount(0);
    await expect(
      authenticatedPage.getByRole("button", { name: "Decline Second Person" }),
    ).toBeFocused();
    await expect(authenticatedPage.locator('[data-slot="toast"]')).toHaveText([
      "That's no longer possible. This page now shows the latest.",
    ]);
  });

  test.describe("on a screen taller than the list", () => {
    test.use({ viewport: { width: 1280, height: 3000 } });

    test("settings: loads every page without scrolling, each page once", async ({
      authenticatedPage,
      next,
    }) => {
      const asked: FollowRequestsQueryVariables[] = [];
      answerPreferences(next);
      answerBlockedUsers(next);
      next.onFetch(
        answer(FollowRequestsDocument, (variables) => {
          const { after } = variables;
          asked.push(variables);
          const page = after ? Number(after.slice("page-".length)) + 1 : 0;
          const isLast = page === 2;
          return {
            data: {
              followRequests: {
                edges: [
                  {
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
      expect(asked).toEqual([
        {},
        { after: "page-0" },
        { after: "page-1" },
      ]);
    });
  });
});
