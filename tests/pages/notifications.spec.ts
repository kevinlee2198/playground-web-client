import type { Page } from "@playwright/test";
import type { NextFixture } from "next/experimental/testmode/playwright";
import { NotificationsDocument } from "@/app/api/read/notifications/notifications.generated";
import { test, expect } from "../fixtures/test-fixtures";
import { answerFeed } from "../fixtures/game-list-answers";
import { answer, answerGraphQL } from "../fixtures/graphql-mock";
import { buildConnection } from "../fixtures/mock-data/connection";
import { serveNotificationEvents } from "../fixtures/notification-events";

function answerTwoWithoutLinks(next: NextFixture) {
  const createdDate = new Date().toISOString();
  next.onFetch(
    answer(NotificationsDocument, () => ({
      data: {
        notifications: buildConnection([
          {
            __typename: "GameStartedNotification" as const,
            id: "notif-started",
            isRead: false,
            createdDate,
            game: null,
          },
          {
            __typename: "GameInvitationReceivedNotification" as const,
            id: "notif-invitation",
            isRead: false,
            createdDate,
            inviter: { displayName: "Other User" },
            game: null,
          },
        ]),
      },
    })),
  );
}

async function marking(page: Page, id: string) {
  const response = await page.waitForResponse((response) =>
    Boolean(response.request().postData()?.includes(id)),
  );
  expect(await response.text()).toContain('"success":true');
}

test.describe("Notifications", () => {
  test("[CRITICAL] the bell shows the server's number, whatever the list holds", async ({
    authenticatedPage,
    next,
  }) => {
    const notificationEvents = await serveNotificationEvents(authenticatedPage);
    answerTwoWithoutLinks(next);
    answerFeed(next);
    await authenticatedPage.goto("/en");
    const bell = authenticatedPage.getByRole("button", { name: "Notifications" });
    const events = await notificationEvents.subscription();
    events.unread(12);
    await expect(bell).toHaveAccessibleName("Notifications, 9+ new");
    await expect(bell.getByText("9+", { exact: true })).toBeVisible();

    await bell.click();
    await expect(authenticatedPage.getByRole("dialog").getByText("A game has started")).toBeVisible();
    await expect(bell).toHaveAccessibleName("Notifications");
    events.unread(3);
    await authenticatedPage.keyboard.press("Escape");

    await expect(bell).toHaveAccessibleName("Notifications, 3 new");
    await expect(bell.getByText("3", { exact: true })).toBeVisible();
  });

  test("[CRITICAL] a started game and an invitation whose game is gone keep their sentences, without links", async ({
    authenticatedPage,
    next,
  }) => {
    answerTwoWithoutLinks(next);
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

  test("a notification without a link is marked as read with Enter and with Space", async ({
    authenticatedPage,
    next,
  }) => {
    answerTwoWithoutLinks(next);
    next.onFetch(
      answerGraphQL(({ field }) =>
        field === "readNotifications"
          ? {
              data: {
                readNotifications: { __typename: "ReadNotificationsResponse", notifications: [] },
              },
            }
          : undefined,
      ),
    );
    answerFeed(next);
    await authenticatedPage.goto("/en");
    const bell = authenticatedPage.getByRole("button", { name: "Notifications" });
    await bell.click();
    const panel = authenticatedPage.getByRole("dialog");
    const started = panel.getByRole("button", { name: /A game has started/ });
    const invitation = panel.getByRole("button", { name: /invited you to a game/ });

    const marksStarted = marking(authenticatedPage, "notif-started");
    await started.press("Enter");
    await marksStarted;
    await expect(started).toHaveAttribute("aria-disabled", "true");
    await expect(started).toBeFocused();
    await expect(invitation).toHaveAttribute("aria-disabled", "false");

    const marksInvitation = marking(authenticatedPage, "notif-invitation");
    await invitation.press("Space");
    await marksInvitation;
    await expect(invitation).toHaveAttribute("aria-disabled", "true");
    await expect(panel.getByRole("button", { name: "Mark all read" })).toHaveCount(0);
  });
});
