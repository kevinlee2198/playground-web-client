import { GamePageDocument } from "@/app/[locale]/game/[id]/game-page.generated";
import { test, expect } from "../fixtures/test-fixtures";
import { answer } from "../fixtures/graphql-mock";
import { withStats } from "../fixtures/game-answers";
import { mockGame } from "../fixtures/mock-data/games";

test.describe("Error page", () => {
  test("Try again fetches the page again once the backend recovers", async ({
    unauthenticatedPage,
    next,
  }) => {
    let backendDown = true;
    next.onFetch(
      answer(GamePageDocument, () =>
        backendDown
          ? new Response(null, { status: 503 })
          : { data: { game: withStats(mockGame(), {}) } },
      ),
    );

    await unauthenticatedPage.goto("/en/game/game-1");
    const failure = unauthenticatedPage.getByRole("heading", { name: "Something went wrong" });
    await expect(failure).toBeVisible();

    backendDown = false;
    await unauthenticatedPage.getByRole("button", { name: "Try again" }).click();

    await expect(unauthenticatedPage.getByRole("button", { name: "Back to Games" })).toBeVisible();
    await expect(failure).toHaveCount(0);
  });
});
