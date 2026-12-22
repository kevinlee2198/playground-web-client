import { test, expect } from "../fixtures/test-fixtures";
import { answerProfileGames } from "../fixtures/game-list-answers";
import { answerGraphQL } from "../fixtures/graphql-mock";

test.describe("Error page", () => {
  test("Try again fetches the page again once the backend recovers", async ({
    unauthenticatedPage,
    next,
  }) => {
    let backendDown = true;
    next.onFetch(
      answerGraphQL(() =>
        backendDown ? new Response(null, { status: 503 }) : undefined,
      ),
    );

    answerProfileGames(next);
    await unauthenticatedPage.goto("/en/user/otheruser");
    await expect(
      unauthenticatedPage.getByRole("heading", { name: "Something went wrong" }),
    ).toBeVisible();

    backendDown = false;
    await unauthenticatedPage.getByRole("button", { name: "Try again" }).click();

    await expect(
      unauthenticatedPage.getByRole("heading", { name: "Other User" }),
    ).toBeVisible();
    await expect(
      unauthenticatedPage.getByRole("heading", { name: "Something went wrong" }),
    ).toHaveCount(0);
  });
});
