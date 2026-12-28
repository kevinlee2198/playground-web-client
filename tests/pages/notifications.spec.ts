import type { Page } from "@playwright/test";
import type { NextFixture } from "next/experimental/testmode/playwright";
import { NotificationsDocument } from "@/app/api/read/notifications/notifications.generated";
import { ReadNotificationsDocument } from "@/components/notification/actions.generated";
import {
  ApproveFollowRequestDocument,
  DeclineFollowRequestDocument,
} from "@/components/profile/actions.generated";
import type { NotificationEntryFragment } from "@/components/notification/notification-item.generated";
import { test, expect } from "../fixtures/test-fixtures";
import { answerFeed } from "../fixtures/game-list-answers";
import { answer } from "../fixtures/graphql-mock";
import { buildConnection } from "../fixtures/mock-data/connection";
import { serveNotificationEvents } from "../fixtures/notification-events";

const started: NotificationEntryFragment = {
  __typename: "GameStartedNotification",
  id: "notif-started",
  isRead: false,
  createdDate: "2026-12-26T09:00:00.123456Z",
  game: null,
};

const invitation: NotificationEntryFragment = {
  __typename: "GameInvitationReceivedNotification",
  id: "notif-invitation",
  isRead: false,
  createdDate: "2026-12-26T08:00:00.654321Z",
  inviter: { displayName: "Other User" },
  game: null,
};

const missed: NotificationEntryFragment = {
  __typename: "NewFollowerNotification",
  id: "notif-missed",
  isRead: false,
  createdDate: "2026-12-26T10:00:00.000789Z",
  follower: { username: "newcomer", displayName: "New Comer" },
};

const followRequest: NotificationEntryFragment = {
  __typename: "FollowRequestReceivedNotification",
  id: "notif-request",
  isRead: true,
  createdDate: "2026-12-26T09:00:00.123456Z",
  requester: { username: "alice", displayName: "Alice" },
  followRequest: { id: "request-alice" },
};

function read(notification: NotificationEntryFragment): NotificationEntryFragment {
  return { ...notification, isRead: true };
}

function answerNotifications(next: NextFixture, entries: () => NotificationEntryFragment[]) {
  next.onFetch(
    answer(NotificationsDocument, () => ({ data: { notifications: buildConnection(entries()) } })),
  );
}

function answerMarking(next: NextFixture) {
  const dates: string[] = [];
  next.onFetch(
    answer(ReadNotificationsDocument, ({ input }) => {
      dates.push(input.upTo);
      return { data: { readNotifications: { __typename: "ReadNotificationsResponse" as const } } };
    }),
  );
  return dates;
}

async function marking(page: Page, { createdDate }: NotificationEntryFragment) {
  const response = await page.waitForResponse((response) =>
    Boolean(response.request().postData()?.includes(createdDate)),
  );
  expect(await response.text()).toContain('"kind":"worked"');
}

test.describe("Notifications", () => {
  test("[CRITICAL] opening the bell marks all as read, and the server's number goes", async ({
    authenticatedPage,
    next,
  }) => {
    const notificationEvents = await serveNotificationEvents(authenticatedPage);
    answerNotifications(next, () => [started, invitation]);
    const markedDates = answerMarking(next);
    answerFeed(next);
    await authenticatedPage.goto("/en");
    const bell = authenticatedPage.getByRole("button", { name: "Notifications" });
    const events = await notificationEvents.subscription();
    events.unread(12);
    await expect(bell).toHaveAccessibleName("Notifications, 9+ new");
    await expect(bell.getByText("9+", { exact: true })).toBeVisible();

    const marks = marking(authenticatedPage, started);
    await bell.click();
    await marks;
    expect(markedDates).toEqual(["2026-12-26T09:00:00.123456Z"]);
    events.unread(0);
    await authenticatedPage.keyboard.press("Escape");

    await expect(authenticatedPage.getByRole("dialog")).toHaveCount(0);
    await expect(bell).toHaveAccessibleName("Notifications");
  });

  test("what was new keeps its mark when live updates start again and the open list is read again", async ({
    authenticatedPage,
    next,
  }) => {
    const notificationEvents = await serveNotificationEvents(authenticatedPage);
    let entries: NotificationEntryFragment[] = [started, invitation];
    answerNotifications(next, () => entries);
    const markedDates = answerMarking(next);
    answerFeed(next);
    await authenticatedPage.goto("/en");
    const events = await notificationEvents.subscription();
    events.unread(2);
    const bell = authenticatedPage.getByRole("button", { name: "Notifications" });
    await expect(bell).toHaveAccessibleName("Notifications, 2 new");
    const marksFirst = marking(authenticatedPage, started);
    await bell.click();
    await marksFirst;
    const marksOfNew = authenticatedPage.getByRole("dialog").getByText("New", { exact: true });
    await expect(marksOfNew).toHaveCount(2);

    entries = [missed, read(started), read(invitation)];
    const marksMissed = marking(authenticatedPage, missed);
    events.fail("UNAVAILABLE");
    (await notificationEvents.subscription(2)).unread(1);
    await marksMissed;

    await expect(marksOfNew).toHaveCount(3);
    expect(markedDates).toEqual([started.createdDate, missed.createdDate]);
  });

  test("a follow request is approved in the bell, which stays open and keeps the keyboard at the entry", async ({
    authenticatedPage,
    next,
  }) => {
    answerNotifications(next, () => [followRequest]);
    next.onFetch(
      answer(ApproveFollowRequestDocument, ({ input }, headers) => {
        expect(input).toEqual({ requestId: "request-alice" });
        expect(headers.has("authorization")).toBe(true);
        return {
          data: { approveFollowRequest: { __typename: "ApproveFollowRequestResponse" as const } },
        };
      }),
    );
    answerFeed(next);
    await authenticatedPage.goto("/en");
    await authenticatedPage.getByRole("button", { name: "Notifications" }).click();
    const panel = authenticatedPage.getByRole("dialog");

    await panel.getByRole("button", { name: "Approve Alice" }).press("Enter");
    await expect(panel.getByText("Approved", { exact: true })).toBeVisible();
    await expect(panel.getByRole("button", { name: "Approve Alice" })).toHaveCount(0);
    await expect(panel.getByRole("link", { name: /Approved$/ })).toBeFocused();
  });

  test("the keyboard stays on Decline when it failed, and goes to the entry when the request is gone", async ({
    authenticatedPage,
    next,
  }) => {
    let entry = followRequest;
    let attempts = 0;
    answerNotifications(next, () => [entry]);
    next.onFetch(
      answer(DeclineFollowRequestDocument, () => {
        attempts += 1;
        if (attempts === 1) return new Response(null, { status: 500 });
        entry = { ...followRequest, followRequest: null };
        return {
          data: {
            declineFollowRequest: { __typename: "RefusedError" as const, reference: "reference-1" },
          },
        };
      }),
    );
    answerFeed(next);
    await authenticatedPage.goto("/en");
    await authenticatedPage.getByRole("button", { name: "Notifications" }).click();
    const panel = authenticatedPage.getByRole("dialog");
    const decline = panel.getByRole("button", { name: "Decline Alice" });

    await decline.press("Enter");
    await expect(authenticatedPage.getByText("Something went wrong. Try again.")).toBeVisible();
    await expect(decline).toBeEnabled();
    await expect(decline).toBeFocused();

    await authenticatedPage.keyboard.press("Enter");
    await expect(
      panel.getByRole("link", { name: /Already answered or withdrawn$/ }),
    ).toBeFocused();
  });

  test("[CRITICAL] a started game and an invitation whose game is gone keep their sentences, without links", async ({
    authenticatedPage,
    next,
  }) => {
    answerNotifications(next, () => [started, invitation].map(read));
    answerFeed(next);
    await authenticatedPage.goto("/en");
    await authenticatedPage
      .getByRole("button", { name: "Notifications" })
      .click();

    const panel = authenticatedPage.getByRole("dialog");
    await expect(panel.getByText("Game Started")).toBeVisible();
    await expect(panel.getByText("A game has started")).toBeVisible();
    await expect(panel.getByText("Game Invitation")).toBeVisible();
    await expect(
      panel.getByText("Other User invited you to a game that's no longer available"),
    ).toBeVisible();
    await expect(panel.getByText("You have a new notification")).toHaveCount(0);
    await expect(panel.getByRole("link")).toHaveCount(0);
  });
});
