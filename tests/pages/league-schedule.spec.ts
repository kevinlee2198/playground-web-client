import { PublishScheduleDocument } from "@/features/league/actions.generated";
import { ScheduleDraftDocument } from "@/features/league/reads/schedule-draft.generated";
import { answer } from "../fixtures/graphql-mock";
import {
  answerLeague,
  answerScheduleLink,
  answerSchedulePage,
  answerSeason,
  answerSeasonGames,
} from "../fixtures/league-answers";
import { waitUntilLive } from "../fixtures/live-control";
import {
  mockDraftGame,
  mockSeason,
  mockSeasonGame,
  mockSeasonTeam,
} from "../fixtures/mock-data/league";
import { scrollsSideways } from "../fixtures/scrolls-sideways";
import { expect, test } from "../fixtures/test-fixtures";

const LONG = "The Riverside Neighborhood Wednesday Evening Recreational XI";
const LONG_WORD = "Donaudampfschifffahrtsgesellschaftskapitaensmannschaftsverein";

test("an organizer makes a schedule on a phone, from the league's page and back to it", async ({
  authenticatedPage: page,
  next,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  let isPublished = false;
  answerLeague(next, { seasons: { edges: [{ node: mockSeason({ canUpdate: true }) }] } });
  answerScheduleLink(next, () => !isPublished);
  answerSeason(next, { games: [] }, "teams");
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
  await page.goto("/en/league/7");
  await expect(page.getByText("The schedule is not out yet")).toBeVisible();
  await page.getByRole("link", { name: "Make the schedule" }).click();

  const show = page.getByRole("button", { name: "Show me the schedule" });
  await waitUntilLive(show);
  await page.getByRole("button", { name: "Add a time" }).click();
  await page.getByLabel("Start time 2", { exact: true }).fill("20:30");
  await page.getByLabel("Weeks").fill("2");
  await expect(page.getByText("1 game an evening, 2 slots. Everybody plays everybody.")).toBeVisible();
  expect(await scrollsSideways(page)).toBe(false);
  await show.click();

  const proposed = page.getByRole("heading", { name: "Proposed schedule" });
  await expect(proposed).toBeFocused();
  const second = page.getByRole("region", { name: "Tuesday, Jan 14, 2031" });
  await expect(second).toContainText("8:30 PM");
  await expect(second).toContainText(LONG);
  expect(await scrollsSideways(page)).toBe(false);

  await page.getByRole("button", { name: "Back to the form" }).click();
  await expect(page.getByRole("form", { name: "Make the schedule" })).toBeFocused();
  await expect(page.getByLabel("Weeks")).toHaveValue("2");
  await expect(page.getByLabel("Start time 2", { exact: true })).toHaveValue("20:30");

  await show.click();
  await expect(proposed).toBeFocused();
  next.onFetch(
    answer(PublishScheduleDocument, ({ input }) => {
      expect(input.games).toHaveLength(2);
      isPublished = true;
      return { data: { publishSchedule: { __typename: "PublishScheduleResponse" as const } } };
    }),
  );
  answerSeasonGames(next, { coming: [mockSeasonGame({ startDate: "2031-01-08T00:00:00Z" })] });
  await page.getByRole("button", { name: "Publish the schedule" }).click();

  await expect(page).toHaveURL(/\/league\/7\?season=71$/);
  await expect(page.getByRole("tabpanel", { name: "Games" })).toContainText("Blues");
  await expect(page.getByRole("link", { name: "Make the schedule" })).toHaveCount(0);
});

test("a schedule that is refused gives way to what is true now", async ({
  authenticatedPage: page,
  next,
}) => {
  answerSchedulePage(next, [
    mockSeasonTeam({ id: "team-Reds" }),
    mockSeasonTeam({ id: "team-Blues", name: "Blues" }),
  ]);
  next.onFetch(
    answer(ScheduleDraftDocument, () => ({
      data: { league: { season: { scheduleDraft: [mockDraftGame("Reds", "Blues")] } } },
    })),
  );
  await page.goto("/en/league/7/schedule");
  const show = page.getByRole("button", { name: "Show me the schedule" });
  await waitUntilLive(show);
  await show.click();
  await expect(page.getByRole("heading", { name: "Proposed schedule" })).toBeFocused();

  next.onFetch(
    answer(PublishScheduleDocument, () => {
      answerSchedulePage(next, [mockSeasonTeam({ id: "team-Reds" })], {
        canPublishSchedule: false,
      });
      return {
        data: {
          publishSchedule: { __typename: "RefusedError" as const, reference: "reference-1" },
        },
      };
    }),
  );
  await page.getByRole("button", { name: "Publish the schedule" }).click();

  await expect(page.getByText(/^You can't make a schedule here right now\./)).toBeVisible();
  await expect(
    page.getByText("That's no longer possible. This page now shows the latest."),
  ).toBeVisible();
});
