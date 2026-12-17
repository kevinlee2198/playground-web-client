import { test, expect, withMeGuardMap } from "../fixtures/test-fixtures";
import { buildConnection } from "../fixtures/mock-data/connection";
import { OTHER_USER_ID } from "../fixtures/test-ids";

test.describe("Notifications", () => {
  test("[CRITICAL] a started game and an invitation whose game is gone keep their sentences, without links", async ({
    authenticatedPage,
    msw,
  }) => {
    const createdDate = new Date().toISOString();
    msw.use(
      withMeGuardMap({
        notifications: {
          data: {
            notifications: buildConnection([
              {
                __typename: "GameStartedNotification",
                id: "notif-started",
                isRead: false,
                createdDate,
                game: null,
              },
              {
                __typename: "GameInvitationReceivedNotification",
                id: "notif-invitation",
                isRead: false,
                createdDate,
                inviter: {
                  id: OTHER_USER_ID,
                  username: "otheruser",
                  displayName: "Other User",
                },
                game: null,
                invitation: null,
              },
            ]),
          },
        },
      }),
    );

    await authenticatedPage.goto("/en");
    await authenticatedPage
      .getByRole("button", { name: "Notifications" })
      .click();

    const panel = authenticatedPage.getByRole("dialog");
    await expect(panel.getByText("Game Started")).toBeVisible();
    await expect(panel.getByText("A game you're in has started")).toBeVisible();
    await expect(panel.getByText("Game Invitation")).toBeVisible();
    await expect(
      panel.getByText("Other User invited you to a game that's no longer available"),
    ).toBeVisible();
    await expect(panel.getByText("You have a new notification")).toHaveCount(0);
    await expect(panel.getByRole("link")).toHaveCount(0);
  });
});
