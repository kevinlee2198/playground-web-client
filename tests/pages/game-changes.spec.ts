import { GameChangesDocument } from "@/features/game-page/reads/game-changes.generated";
import { expectToKeepFocus } from "../fixtures/focus";
import { answerGamePage } from "../fixtures/game-answers";
import { answer } from "../fixtures/graphql-mock";
import { waitUntilLive } from "../fixtures/live-control";
import { buildConnection } from "../fixtures/mock-data/connection";
import { mockChange } from "../fixtures/mock-data/game-changes";
import {
  belongsToSeason,
  mockTeam,
  nothingAllowed,
  pointsScore,
} from "../fixtures/mock-data/games";
import { expect, test } from "../fixtures/test-fixtures";

const leagueGame = {
  ...nothingAllowed,
  ...belongsToSeason,
  kind: "REGULAR" as const,
  gameStatus: "COMPLETE" as const,
  sides: [
    mockTeam({ id: "reds", name: "Reds", score: pointsScore(21) }),
    mockTeam({ id: "blues", name: "Blues", score: pointsScore(18) }),
  ],
};

test("the list of changes opens, loads more and closes by the keyboard, which keeps its place", async ({
  authenticatedPage: page,
  next,
}) => {
  answerGamePage(next, { ...leagueGame, changes: { __typename: "GameChangeConnection" } });
  next.onFetch(
    answer(GameChangesDocument, ({ after }) => {
      const changes = after
        ? buildConnection([
            mockChange({ id: "2", action: "RESULT_OBJECTED", by: { name: "Ben" }, note: "Ask Cat." }),
            mockChange({ id: "1" }),
          ])
        : {
            ...buildConnection(
              Array.from({ length: 20 }, (_, index) => mockChange({ id: `${22 - index}` })),
            ),
            pageInfo: { hasNextPage: true, endCursor: "cursor-3" },
          };
      return { data: { game: { changes } } };
    }),
  );
  await page.goto("/en/game/game-1");
  const button = page.getByRole("button", { name: "Changes" });
  await waitUntilLive(button);
  await button.press("Enter");

  const dialog = page.getByRole("dialog", { name: "Changes" });
  await expect(dialog.getByRole("listitem")).toHaveCount(20);
  await expect(dialog.locator(":focus")).toHaveCount(1);
  const entry = (await dialog.getByRole("listitem").first().boundingBox())!;
  const scrollBar = (await dialog.locator("[data-slot=scroll-area-scrollbar]").boundingBox())!;
  expect(entry.x + entry.width).toBeLessThanOrEqual(scrollBar.x);

  await dialog.getByRole("button", { name: "Load More" }).press("Enter");
  await expect(dialog.getByRole("listitem")).toHaveCount(22);
  await expect(dialog.getByText("Ben said it's wrong")).toBeInViewport();
  await expectToKeepFocus(dialog.getByRole("listitem").nth(19));

  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expectToKeepFocus(button);
});

test("somebody for whom the server has no list gets no button for it", async ({
  authenticatedPage: page,
  next,
}) => {
  answerGamePage(next, leagueGame);
  await page.goto("/en/game/game-1");
  await expect(page.getByRole("main").getByText("Final", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Changes" })).toHaveCount(0);
});
