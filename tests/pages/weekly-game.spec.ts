import type { Locator, Page } from "@playwright/test";
import type { NextFixture } from "next/experimental/testmode/playwright";
import { CancelGameDocument } from "@/features/game-page/game-lifecycle.generated";
import { AnswerGameDocument } from "@/features/game/answers/answer-game.generated";
import {
  AddSkipDateDocument,
  ChangeWeeklyGameDocument,
  CreateWeeklyGameDocument,
  EndWeeklyGameDocument,
  RemoveSkipDateDocument,
  SetAlwaysInDocument,
} from "@/features/group/weekly-game/actions.generated";
import {
  NewWeeklyGamePageDocument,
  type OpenedWeeklyGameFragment,
  WeeklyGamePageDocument,
} from "@/features/group/weekly-game/weekly-game-pages.generated";
import type { GameAnswer } from "@/graphql/enums.generated";
import type { CreateGameSeriesInput } from "@/graphql/inputs.generated";
import { answerGamePage, mockSavedAnswer } from "../fixtures/game-answers";
import { answer } from "../fixtures/graphql-mock";
import { answerGroup, answerGroupGames } from "../fixtures/group-answers";
import { waitUntilLive } from "../fixtures/live-control";
import { belongsToGroup, nothingAllowed, startInNewYork } from "../fixtures/mock-data/games";
import { mockGroupDate } from "../fixtures/mock-data/group-page";
import { mockMember } from "../fixtures/mock-data/members";
import {
  mockComingGame,
  mockOpenedWeeklyGame,
  mockTouchedGame,
  mockWeeklyGame,
} from "../fixtures/mock-data/weekly-games";
import { expect, test } from "../fixtures/test-fixtures";

const GROUP = "/en/group/group-1";
const ORGANIZER = { canUpdate: true, canLeave: false };

function answerNewWeeklyGamePage(
  next: NextFixture,
  {
    canUpdate = true,
    timezone = "America/New_York",
  }: { canUpdate?: boolean; timezone?: string } = {},
) {
  next.onFetch(
    answer(NewWeeklyGamePageDocument, () => ({
      data: {
        group: {
          id: "group-1",
          name: "Tuesday Hoops",
          sportType: "BASKETBALL" as const,
          timezone,
          canUpdate,
        },
      },
    })),
  );
}

function answerWeeklyGamePage(
  next: NextFixture,
  opened: () => OpenedWeeklyGameFragment,
  canUpdate = true,
) {
  next.onFetch(
    answer(WeeklyGamePageDocument, ({ groupId, seriesId }) => {
      expect({ groupId, seriesId }).toEqual({ groupId: "group-1", seriesId: "series-1" });
      return {
        data: {
          group: {
            id: "group-1",
            name: "Tuesday Hoops",
            timezone: "America/New_York",
            series: { ...opened(), canUpdate },
          },
        },
      };
    }),
  );
}

async function pickInNextMonth(page: Page, field: Locator) {
  await field.click();
  const calendar = page.getByRole("grid");
  await expect(calendar).toBeVisible();
  const shown = await calendar.getAttribute("aria-label");
  await page.getByRole("button", { name: "Go to the Next Month" }).click();
  await expect(calendar).not.toHaveAttribute("aria-label", shown!);
  await calendar.getByRole("button", { name: / 15th, / }).click();
  await expect(calendar).toHaveCount(0);
}

test("an organizer makes a weekly game, is always in, and cancels one evening", async ({
  authenticatedPage: page,
  next,
}) => {
  const made: CreateGameSeriesInput[] = [];
  let isAlwaysIn = false;
  let isOff = false;
  const games = [
    { id: "date-1", day: "2031-01-09" },
    { id: "date-2", day: "2031-01-16" },
  ];
  const own = () =>
    isAlwaysIn ? { answer: "IN" as const, waitingPosition: null, invitedBy: null } : null;
  const gameOf = ({ id, day }: (typeof games)[number]) => ({
    id,
    revision: 1 + Number(isAlwaysIn) + Number(isOff && id === "date-1"),
    gameStatus: isOff && id === "date-1" ? ("CANCELLED" as const) : ("SCHEDULED" as const),
    startDate: `${day}T19:00-05:00`,
    viewerAthlete: own(),
  });

  function answerFirstGame(canCancel: boolean) {
    const { startDate, ...game } = gameOf(games[0]);
    answerGamePage(next, {
      ...nothingAllowed,
      ...belongsToGroup,
      ...game,
      ...startInNewYork(startDate),
      canCancel,
    });
  }

  answerGroup(next, ORGANIZER);
  answerNewWeeklyGamePage(next);
  answerGroupGames(next, {
    dates: () => (made.length > 0 ? games.map((game) => mockGroupDate(gameOf(game))) : []),
    weeklyGames: () =>
      made.map(({ name }) =>
        mockWeeklyGame({
          name,
          canUpdate: true,
          viewerAlwaysIn: isAlwaysIn,
          regulars: isAlwaysIn ? [mockMember()] : [],
          comingGames: games.map((game) => {
            const { revision, gameStatus, viewerAthlete } = gameOf(game);
            const answered = viewerAthlete?.answer ?? null;
            return mockComingGame(game.id, game.day, answered, { revision, gameStatus });
          }),
        }),
      ),
  });
  next.onFetch(
    answer(CreateWeeklyGameDocument, ({ input }) => {
      made.push(input);
      return { data: { createGameSeries: { __typename: "CreateGameSeriesResponse" as const } } };
    }),
  );
  next.onFetch(
    answer(SetAlwaysInDocument, ({ alwaysIn }) => {
      isAlwaysIn = alwaysIn;
      return { data: { setAlwaysIn: { __typename: "SetAlwaysInResponse" as const } } };
    }),
  );
  next.onFetch(
    answer(CancelGameDocument, ({ input }) => {
      expect(input.gameId).toBe("date-1");
      isOff = true;
      answerFirstGame(false);
      return { data: { cancelGame: { __typename: "CancelGameResponse" as const } } };
    }),
  );
  await page.goto(GROUP);
  const panel = page.getByRole("tabpanel", { name: "Next" });
  await panel.getByRole("link", { name: "Weekly game" }).click();

  const save = page.getByRole("button", { name: "Save" });
  await waitUntilLive(save);
  await page.getByRole("textbox", { name: "Name" }).fill("Thursday run");
  await page.getByPlaceholder("Select a format").click();
  await page.getByRole("option", { name: "5v5" }).click();
  await expect(page.getByRole("option")).toHaveCount(0);
  await page.getByRole("checkbox", { name: "Thursday" }).click();
  await save.click();

  await expect(page).toHaveURL(new RegExp(`${GROUP}$`));
  expect(made).toHaveLength(1);
  expect(made[0]).toMatchObject({ groupId: "group-1", days: ["THURSDAY"] });
  const weekly = page.getByRole("region", { name: "Weekly games" });
  await expect(weekly.getByRole("heading", { name: "Thursday run" })).toBeVisible();
  await expect(panel.getByRole("button", { name: "I'm in" })).toHaveCount(2);

  const alwaysIn = weekly.getByRole("switch", { name: "Always in" });
  await waitUntilLive(alwaysIn);
  await alwaysIn.click();
  await expect(weekly).toContainText("You're in on January 9 and January 16.");

  answerFirstGame(true);
  await panel.getByRole("link", { name: "Who is in" }).first().click();
  await expect(page).toHaveURL(/\/game\/date-1/);
  const menu = page.getByRole("main").getByRole("button", { name: "More options" });
  await waitUntilLive(menu);
  await menu.click();
  await page.getByRole("menuitem", { name: "Cancel the game" }).click();
  const question = page.getByRole("alertdialog", { name: "Cancel this game?" });
  await question.getByRole("button", { name: "Cancel the game" }).click();
  await expect(question).toHaveCount(0);

  await page.goto(GROUP);
  await expect(panel.getByText("Cancelled", { exact: true })).toBeVisible();
  await expect(panel.getByRole("button", { name: "I'm in" })).toHaveCount(1);
});

test("an organizer who chose no day is taken to the days", async ({
  authenticatedPage: page,
  next,
}) => {
  await page.setViewportSize({ width: 360, height: 640 });
  answerNewWeeklyGamePage(next);
  await page.goto(`${GROUP}/weekly-game`);
  const save = page.getByRole("button", { name: "Save" });
  await waitUntilLive(save);
  await page.getByPlaceholder("Select a format").click();
  await page.getByRole("option", { name: "5v5" }).click();
  await expect(page.getByRole("option")).toHaveCount(0);
  await save.click();

  await expect(page.getByText("Choose at least one day.")).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole("checkbox", { name: "Monday" })).toBeFocused();
});

test("a member does not find the form for a weekly game", async ({
  authenticatedPage: page,
  next,
}) => {
  answerNewWeeklyGamePage(next, { canUpdate: false });
  await page.goto(`${GROUP}/weekly-game`);

  await expect(page.getByText("Page not found")).toBeVisible();
  await expect(page.getByRole("button", { name: "Save" })).toHaveCount(0);
});

test("an organizer changes a weekly game, skips one evening and takes it back, and ends it", async ({
  authenticatedPage: page,
  next,
}) => {
  let opened = mockOpenedWeeklyGame({
    comingGames: [
      mockTouchedGame("date-1", "2031-01-09"),
      mockTouchedGame("date-2", "2031-01-16", { changedByHand: true }),
    ],
  });
  answerGroup(next, ORGANIZER);
  answerGroupGames(next, {
    weeklyGames: () => [
      mockWeeklyGame({ name: opened.name, lastDay: opened.lastDay, canUpdate: true }),
    ],
  });
  answerWeeklyGamePage(next, () => opened);
  next.onFetch(
    answer(ChangeWeeklyGameDocument, ({ input }) => {
      expect(input).toEqual({ seriesId: "series-1", name: "Evening run" });
      opened = { ...opened, name: "Evening run" };
      return { data: { updateGameSeries: { __typename: "UpdateGameSeriesResponse" as const } } };
    }),
  );
  next.onFetch(
    answer(AddSkipDateDocument, ({ input }) => {
      opened = { ...opened, skipDates: [input.date] };
      return {
        data: { addGameSeriesSkipDate: { __typename: "AddGameSeriesSkipDateResponse" as const } },
      };
    }),
  );
  next.onFetch(
    answer(RemoveSkipDateDocument, ({ input }) => {
      expect(opened.skipDates).toEqual([input.date]);
      opened = { ...opened, skipDates: [] };
      return {
        data: {
          removeGameSeriesSkipDate: { __typename: "RemoveGameSeriesSkipDateResponse" as const },
        },
      };
    }),
  );
  next.onFetch(
    answer(EndWeeklyGameDocument, ({ lastDay }) => {
      opened = { ...opened, lastDay };
      return { data: { endGameSeries: { __typename: "EndGameSeriesResponse" as const } } };
    }),
  );
  await page.goto(GROUP);
  await page.getByRole("link", { name: "Edit Thursday run" }).click();

  const save = page.getByRole("button", { name: "Save" });
  await waitUntilLive(save);
  await expect(
    page.getByText(/^January 9 and January 16 change too.* changed by hand on January 16 stays/),
  ).toBeVisible();
  await page.getByRole("textbox", { name: "Name" }).fill("Evening run");
  await save.click();
  await expect(page).toHaveURL(new RegExp(`${GROUP}$`));
  await page.getByRole("link", { name: "Edit Evening run" }).click();

  const skipped = page.getByRole("region", { name: "No game on" });
  const add = skipped.getByRole("button", { name: "Add" });
  await waitUntilLive(add);
  await pickInNextMonth(page, skipped.getByRole("button", { name: /^Date/ }));
  await add.click();
  await expect(skipped.getByRole("listitem")).toHaveText(/ 15, /);
  await skipped.getByRole("button", { name: /^Remove / }).click();
  await expect(skipped.getByRole("listitem")).toHaveCount(0);
  await expect(skipped.getByRole("heading", { name: "No game on" })).toBeFocused();

  await page.getByRole("button", { name: "End the weekly game" }).click();
  const question = page.getByRole("alertdialog", { name: "End this weekly game?" });
  await expect(question).toBeVisible();
  await pickInNextMonth(page, question.getByRole("button", { name: /^Last day/ }));
  await question.getByRole("button", { name: "End", exact: true }).click();

  await expect(page).toHaveURL(new RegExp(`${GROUP}$`));
  await expect(page.getByRole("region", { name: "Weekly games" })).toContainText(
    /Every Thursday until \w+ 15, /,
  );
});

test("an organizer changes the days: nothing ends before the new one is saved", async ({
  authenticatedPage: page,
  next,
}) => {
  const made: CreateGameSeriesInput[] = [];
  const opened = mockOpenedWeeklyGame({ lastDay: "2031-01-30" });
  answerGroup(next, ORGANIZER);
  answerGroupGames(next, {
    weeklyGames: () => [
      ...made.map(({ name, days, firstDay }) =>
        mockWeeklyGame({
          id: "series-2",
          name: `${name}, new`,
          days,
          firstDay,
          canUpdate: true,
          comingGames: [],
        }),
      ),
      mockWeeklyGame({
        lastDay: made[0]?.replaces?.lastDay ?? opened.lastDay,
        canUpdate: true,
      }),
    ],
  });
  answerWeeklyGamePage(next, () => opened);
  next.onFetch(
    answer(CreateWeeklyGameDocument, ({ input }) => {
      made.push(input);
      return { data: { createGameSeries: { __typename: "CreateGameSeriesResponse" as const } } };
    }),
  );
  await page.goto(GROUP);
  const weekly = page.getByRole("region", { name: "Weekly games" });
  const edit = page.getByRole("link", { name: "Edit Thursday run" });
  const otherDays = page.getByRole("switch", { name: "Change the days" });
  await edit.click();
  await waitUntilLive(otherDays);
  await otherDays.click();
  await expect(page.getByRole("button", { name: /^First day/ })).toContainText("January 31, 2031");
  await page.goBack();
  await expect(weekly).toContainText("Every Thursday until January 30, 2031.");
  expect(made).toHaveLength(0);

  await edit.click();
  await waitUntilLive(otherDays);
  await otherDays.click();
  await page.getByRole("checkbox", { name: "Thursday" }).click();
  await page.getByRole("checkbox", { name: "Tuesday" }).click();
  await page.getByRole("button", { name: "Save" }).click();

  await expect(page).toHaveURL(new RegExp(`${GROUP}$`));
  await expect(weekly).toContainText("Every Tuesday from January 31, 2031.");
  await expect(weekly).toContainText("Every Thursday until January 30, 2031.");
  expect(made).toHaveLength(1);
  expect(made[0].replaces).toEqual({ seriesId: "series-1", lastDay: "2031-01-30" });
});

test("a member does not find a weekly game's own page", async ({
  authenticatedPage: page,
  next,
}) => {
  answerWeeklyGamePage(next, () => mockOpenedWeeklyGame(), false);
  await page.goto(`${GROUP}/weekly-game/series-1`);

  await expect(page.getByText("Page not found")).toBeVisible();
  await expect(page.getByRole("button", { name: "Save" })).toHaveCount(0);
});

test("a weekly game that couldn't be read is not called missing", async ({
  authenticatedPage: page,
  next,
}) => {
  next.onFetch(
    answer(WeeklyGamePageDocument, () => ({
      data: {
        group: {
          id: "group-1",
          name: "Tuesday Hoops",
          timezone: "America/New_York",
          series: null,
        },
      },
      errors: [
        {
          message: "Unavailable",
          locations: [],
          path: ["group", "series"],
          extensions: { classification: "INTERNAL_ERROR" },
        },
      ],
    })),
  );
  await page.goto(`${GROUP}/weekly-game/series-1`);

  await expect(page.getByRole("heading", { name: "This page couldn't load." })).toBeVisible();
});

test("a member is always in, then not, and sees the games it touches", async ({
  authenticatedPage: page,
  next,
}) => {
  let isAlwaysIn = false;
  let revision = 1;
  const games = [
    { id: "date-1", day: "2031-01-09", own: null as GameAnswer | null },
    { id: "date-2", day: "2031-01-16", own: null as GameAnswer | null },
  ];
  const dates = () =>
    games.map(({ id, day, own }) =>
      mockGroupDate({
        id,
        revision,
        startDate: `${day}T19:00-05:00`,
        viewerAthlete: own && { answer: own, waitingPosition: null, invitedBy: null },
      }),
    );

  answerGroup(next);
  answerGroupGames(next, {
    dates,
    weeklyGames: () => [
      mockWeeklyGame({
        viewerAlwaysIn: isAlwaysIn,
        comingGames: games.map(({ id, day, own }) => mockComingGame(id, day, own, { revision })),
      }),
    ],
  });
  next.onFetch(
    answer(SetAlwaysInDocument, ({ seriesId, alwaysIn }) => {
      expect(seriesId).toBe("series-1");
      isAlwaysIn = alwaysIn;
      if (alwaysIn) for (const game of games) game.own ??= "IN";
      revision += 1;
      return { data: { setAlwaysIn: { __typename: "SetAlwaysInResponse" as const } } };
    }),
  );
  next.onFetch(
    answer(AnswerGameDocument, ({ input }) => {
      const index = games.findIndex(({ id }) => id === input.gameId);
      games[index].own = input.answer;
      revision += 1;
      return { data: { answerGame: mockSavedAnswer(dates()[index]) } };
    }),
  );
  await page.goto(GROUP);

  const weekly = page.getByRole("region", { name: "Weekly games" });
  await expect(weekly).toContainText("Then every Thursday. Answers open two weeks before.");
  await expect(weekly.getByRole("button")).toHaveCount(0);
  await expect(weekly.getByRole("link")).toHaveCount(0);
  const alwaysIn = weekly.getByRole("switch", { name: "Always in" });
  await waitUntilLive(alwaysIn);
  await alwaysIn.click();

  await expect(weekly).toContainText("You're in on January 9 and January 16.");
  await expect(alwaysIn).toBeChecked();
  const first = page.getByRole("tabpanel", { name: "Next" }).getByRole("listitem").first();
  await expect(first.getByRole("button", { name: "I'm in" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  await alwaysIn.click();
  await expect(weekly).toContainText("You're still in on January 9 and January 16.");
  await expect(alwaysIn).not.toBeChecked();

  await first.getByRole("button", { name: "Can't make it" }).click();
  await expect(weekly).toContainText("You're still in on January 16.");
});

test.describe("on a device where it is still yesterday", () => {
  test.use({ timezoneId: "Pacific/Pago_Pago" });

  test("a weekly game begins on the day it is at the group", async ({
    authenticatedPage: page,
    next,
  }) => {
    const timeZone = "Pacific/Kiritimati";
    answerNewWeeklyGamePage(next, { timezone: timeZone });
    await page.goto(`${GROUP}/weekly-game`);

    await expect(page.getByRole("button", { name: /^First day/ })).toContainText(
      new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone }).format(new Date()),
    );
  });
});
