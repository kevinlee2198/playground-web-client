import type { Locator } from "@playwright/test";
import { test, expect, withMeGuard } from "../fixtures/test-fixtures";
import { buildConnection } from "../fixtures/mock-data/connection";
import {
  mockGameViewerCan,
  mockLoggedGame,
  mockParticipant,
} from "../fixtures/mock-data/games";

async function box(locator: Locator) {
  const rect = await locator.boundingBox();
  if (!rect) throw new Error("element has no box");
  return rect;
}

for (const zone of ["Pacific/Kiritimati", "America/Los_Angeles"]) {
  test.describe(`logged game page in ${zone}`, () => {
    test.use({ timezoneId: zone });

    test("shows Played and Recorded by, with no time", async ({
      authenticatedPage,
      next,
    }) => {
      next.onFetch(withMeGuard(() => ({ data: { game: mockLoggedGame() } })));
      await authenticatedPage.goto("/en/game/game-logged-1");

      await expect(
        authenticatedPage.getByText("Played Sunday, Nov 22, 2026"),
      ).toBeVisible();
      await expect(
        authenticatedPage.locator('time[datetime="2026-11-22"]'),
      ).toHaveText("Sunday, Nov 22, 2026");
      await expect(
        authenticatedPage.getByRole("link", { name: "@dev" }),
      ).toHaveAttribute("href", "/en/user/dev");
      await expect(authenticatedPage.locator("main")).not.toContainText(
        /12:00/,
      );
    });
  });
}

test("owner sees the matchup and No score recorded, with no Edit Score", async ({
  authenticatedPage,
  next,
}) => {
  next.onFetch(withMeGuard(() => ({ data: { game: mockLoggedGame() } })));
  await authenticatedPage.goto("/en/game/game-logged-1");

  await expect(
    authenticatedPage.getByText("Alice Example vs Bob Example"),
  ).toBeVisible();
  await expect(authenticatedPage.getByText("No score recorded")).toBeVisible();
  await expect(
    authenticatedPage.getByRole("button", { name: "Edit Score" }),
  ).toHaveCount(0);
});

test("a non-member sees No score recorded", async ({
  authenticatedPage,
  next,
}) => {
  next.onFetch(
    withMeGuard(() => ({
      data: {
        game: mockLoggedGame({
          viewerGameRole: null,
          viewerCan: mockGameViewerCan(),
        }),
      },
    })),
  );
  await authenticatedPage.goto("/en/game/game-logged-1");

  await expect(authenticatedPage.getByText("No score recorded")).toBeVisible();
});

test.describe("logged game page on a 320px-wide phone", () => {
  test.use({ viewport: { width: 320, height: 640 } });

  test("stacks Played over Recorded by and keeps long names inside the hero", async ({
    authenticatedPage,
    next,
  }) => {
    const username = "u".repeat(255);
    const longName = "Bartholomew".repeat(6);
    next.onFetch(
      withMeGuard(() => ({
        data: {
          game: mockLoggedGame({
            recording: {
              recordedAt: "2026-11-23T02:00:00Z",
              recordedBy: {
                __typename: "User",
                id: "user-dev",
                username,
                displayName: "Dev",
                profilePicture: null,
              },
            },
            participants: buildConnection([
              mockParticipant({
                __typename: "IndividualParticipant",
                id: "participant-long",
                participant: {
                  __typename: "User",
                  id: "user-long",
                  displayName: longName,
                  username: "long",
                  profilePicture: null,
                },
              }),
              mockParticipant({
                __typename: "IndividualParticipant",
                id: "participant-bob",
                participant: {
                  __typename: "User",
                  id: "user-bob",
                  displayName: "Bob Example",
                  username: "bob",
                  profilePicture: null,
                },
              }),
            ]),
          }),
        },
      })),
    );
    await authenticatedPage.goto("/en/game/game-logged-1");

    const time = authenticatedPage.locator('time[datetime="2026-11-22"]');
    const hero = authenticatedPage.locator("section", { has: time });
    const played = hero.getByText("Played Sunday, Nov 22, 2026");
    const recordedBy = hero.getByText(`Recorded by @${username}`);
    const matchup = hero.getByText(`${longName} vs Bob Example`, { exact: true });
    await expect(played).toBeVisible();
    await expect(recordedBy).toBeVisible();
    await expect(matchup).toBeVisible();
    await expect(hero.getByText("·", { exact: true })).toBeHidden();

    const heroBox = await box(hero);
    const playedBox = await box(played);
    const timeBox = await box(time);
    const recordedByBox = await box(recordedBy);
    expect(Math.abs(timeBox.y - playedBox.y)).toBeLessThan(8);
    expect(recordedByBox.y).toBeGreaterThanOrEqual(playedBox.y + playedBox.height - 1);
    for (const inner of [recordedByBox, await box(matchup)]) {
      expect(inner.x).toBeGreaterThanOrEqual(heroBox.x);
      expect(inner.x + inner.width).toBeLessThanOrEqual(heroBox.x + heroBox.width);
    }
  });
});
