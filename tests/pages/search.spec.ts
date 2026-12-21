import { test, expect } from "../fixtures/test-fixtures";
import { answerGraphQL } from "../fixtures/graphql-mock";
import { mockEmptySearchResponse } from "../fixtures/mock-data/search";

test.describe("Search Page", () => {
  test("[CRITICAL] renders without auth", async ({ unauthenticatedPage }) => {
    await unauthenticatedPage.goto("/en/search");
    await expect(
      unauthenticatedPage.getByRole("heading", { name: "Search" }),
    ).toBeVisible();
  });

  test("[CRITICAL] search input is visible", async ({
    unauthenticatedPage,
  }) => {
    await unauthenticatedPage.goto("/en/search");
    await expect(
      unauthenticatedPage.getByPlaceholder(/search/i).first(),
    ).toBeVisible();
  });

  test("search results render with query param", async ({
    unauthenticatedPage,
  }) => {
    await unauthenticatedPage.goto("/en/search?q=found");
    await expect(unauthenticatedPage.getByText("Found User")).toBeVisible();
  });

  test("empty results show no results message", async ({
    unauthenticatedPage,
    next,
  }) => {
    next.onFetch(answerGraphQL(() => mockEmptySearchResponse()));
    await unauthenticatedPage.goto("/en/search?q=nonexistent");
    await expect(unauthenticatedPage.getByText(/no users found/i)).toBeVisible();
  });
});
