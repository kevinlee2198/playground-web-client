import { ScheduleDraftDocument } from "@/features/league/reads/schedule-draft.generated";
import { answer } from "../fixtures/graphql-mock";
import { answerSchedulePage } from "../fixtures/league-answers";
import { waitUntilLive } from "../fixtures/live-control";
import { mockDraftGame, mockSeasonTeam } from "../fixtures/mock-data/league";
import { scrollsSideways } from "../fixtures/scrolls-sideways";
import { expect, test } from "../fixtures/test-fixtures";

const LONG = "The Riverside Neighborhood Wednesday Evening Recreational XI";
const LONG_WORD = "Donaudampfschifffahrtsgesellschaftskapitaensmannschaftsverein";

test("an organizer sees a proposed schedule on a phone, and goes back to the form", async ({
  authenticatedPage: page,
  next,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  answerSchedulePage(next, [
    mockSeasonTeam({ id: `team-${LONG}`, name: LONG }),
    mockSeasonTeam({ id: `team-${LONG_WORD}`, name: LONG_WORD }),
  ]);
  next.onFetch(
    answer(ScheduleDraftDocument, ({ input }) => {
      expect(input).toMatchObject({ startTimes: ["19:00", "20:30"], courts: [], weeks: 2 });
      const scheduleDraft = [
        mockDraftGame(LONG, LONG_WORD, { localStart: "2031-01-07T19:00" }),
        mockDraftGame(LONG_WORD, LONG, { localStart: "2031-01-14T20:30" }),
      ];
      return { data: { league: { season: { scheduleDraft } } } };
    }),
  );
  await page.goto("/en/league/7/schedule");

  const show = page.getByRole("button", { name: "Show me the schedule" });
  await waitUntilLive(show);
  await page.getByRole("button", { name: "Add a time" }).click();
  await page.getByLabel("Start time 2", { exact: true }).fill("20:30");
  await page.getByLabel("Weeks").fill("2");
  await expect(page.getByText("1 game an evening, 2 slots. Everybody plays everybody.")).toBeVisible();
  expect(await scrollsSideways(page)).toBe(false);
  await show.click();

  await expect(page.getByRole("heading", { name: "Proposed schedule" })).toBeFocused();
  const second = page.getByRole("region", { name: "Tuesday, Jan 14, 2031" });
  await expect(second).toContainText("8:30 PM");
  await expect(second).toContainText(LONG);
  expect(await scrollsSideways(page)).toBe(false);

  await page.getByRole("button", { name: "Back to the form" }).click();
  await expect(page.getByRole("form", { name: "Make the schedule" })).toBeFocused();
  await expect(page.getByLabel("Weeks")).toHaveValue("2");
  await expect(page.getByLabel("Start time 2", { exact: true })).toHaveValue("20:30");
});
