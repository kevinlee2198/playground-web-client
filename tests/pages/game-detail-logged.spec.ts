import { test, expect, withMeGuard } from "../fixtures/test-fixtures";
import { mockLoggedGame } from "../fixtures/mock-data/games";

for (const zone of ["Pacific/Kiritimati", "America/Los_Angeles"]) {
  test.describe(`logged game page in ${zone}`, () => {
    test.use({ timezoneId: zone });

    test("shows Played and Recorded by, with no time", async ({
      authenticatedPage,
      msw,
    }) => {
      msw.use(withMeGuard(() => ({ data: { game: mockLoggedGame() } })));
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
