import { http, HttpResponse } from "msw";
import { test, expect } from "../fixtures/test-fixtures";

test.describe("Error page", () => {
  test("Try again fetches the page again once the backend recovers", async ({
    unauthenticatedPage,
    msw,
  }) => {
    let backendDown = true;
    msw.use(
      http.post("*/graphql", () =>
        backendDown ? new HttpResponse(null, { status: 503 }) : undefined,
      ),
    );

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
