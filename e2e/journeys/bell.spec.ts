import { expect, test } from "@playwright/test";
import { NotificationEventsDocument } from "@/features/notifications/notification-events.generated";
import { openLive } from "../helpers/live";
import { makePerson } from "../helpers/people";
import { signIn } from "../helpers/sign-in";

test(
  "a new follower shows on the bell at once",
  { tag: "@engines" },
  async ({ page: annsPage, browser }) => {
    const [ann, ben] = await Promise.all([makePerson("Ann"), makePerson("Ben")]);
    await using bensPage = await browser.newPage();
    const refusal = annsPage.locator('[data-slot="toast"]');

    await bensPage.goto("/en/games");
    await signIn(bensPage, ben);
    const { starts } = await openLive(bensPage, "/en/games", NotificationEventsDocument);
    await expect(bensPage.getByRole("button", { name: "Notifications", exact: true })).toBeVisible();

    await annsPage.goto("/en/games");
    await signIn(annsPage, ann);
    await annsPage.goto(`/en/user/${ben.username}`);
    await annsPage.getByRole("button", { name: `Follow ${ben.username}`, exact: true }).click();
    await expect(
      annsPage.getByRole("button", { name: `Unfollow ${ben.username}`, exact: true }).or(refusal),
    ).toBeVisible();
    expect(await refusal.allInnerTexts(), "the app should not refuse the follow").toEqual([]);

    const bell = bensPage.getByRole("button", { name: "Notifications, 1 new", exact: true });
    await expect(bell).toBeVisible();
    expect(starts(), "the number should come as an event, not with a new start").toBe(1);

    await bell.click();
    await expect(
      bensPage.getByRole("dialog").getByText(`${ann.username} started following you`),
    ).toBeVisible();
  },
);
