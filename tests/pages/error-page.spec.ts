import { GamePageDocument } from "@/app/[locale]/game/[id]/game-page.generated";
import { test, expect } from "../fixtures/test-fixtures";
import { answer } from "../fixtures/graphql-mock";
import { withStats } from "../fixtures/game-answers";
import { mockGame } from "../fixtures/mock-data/games";

test.describe("Error page", () => {
  test("Try again fetches the page again once it can be drawn", async ({
    unauthenticatedPage,
    next,
  }) => {
    const game = withStats(mockGame(), {});
    let isBroken = true;
    next.onFetch(
      answer(GamePageDocument, () =>
        isBroken ? Response.json({ data: { game: { ...game, media: null } } }) : { data: { game } },
      ),
    );

    await unauthenticatedPage.goto("/en/game/game-1");
    const failure = unauthenticatedPage.getByRole("heading", { name: "Something went wrong" });
    await expect(failure).toBeVisible();

    isBroken = false;
    await unauthenticatedPage.getByRole("button", { name: "Try again" }).click();

    await expect(unauthenticatedPage.getByRole("button", { name: "Back to Games" })).toBeVisible();
    await expect(failure).toHaveCount(0);
  });
});
