import { openWithoutSession } from "../fixtures/sign-in-state";
import { test, expect } from "../fixtures/test-fixtures";

test.describe("Create Game Page", () => {
  test("[CRITICAL] unauthenticated: asks to sign in, at the same address", async ({
    unauthenticatedPage,
  }) => {
    await openWithoutSession(unauthenticatedPage, "/en/game");
  });

  test("[CRITICAL] authenticated: renders Create Game heading", async ({
    authenticatedPage,
  }) => {
    await authenticatedPage.goto("/en/game");
    await expect(
      authenticatedPage.getByRole("heading", { name: "Create Game" }),
    ).toBeVisible();
  });

  test("authenticated: back button is visible", async ({
    authenticatedPage,
  }) => {
    await authenticatedPage.goto("/en/game");
    const back = authenticatedPage.getByRole("button", {
      name: /back to games/i,
    });
    await expect(back).toBeVisible();
  });

  test("authenticated: form renders with sport type selector", async ({
    authenticatedPage,
  }) => {
    await authenticatedPage.goto("/en/game");
    await expect(
      authenticatedPage.getByText(/sport/i).first(),
    ).toBeVisible();
  });

  test("authenticated: a keyboard-focused visibility option rings its whole card", async ({
    authenticatedPage,
  }) => {
    await authenticatedPage.goto("/en/game");
    await authenticatedPage.getByRole("radio", { name: "Public" }).focus();
    await authenticatedPage.keyboard.press("ArrowDown");

    const protectedRadio = authenticatedPage.getByRole("radio", { name: "Protected" });
    await expect(protectedRadio).toBeFocused();
    const card = authenticatedPage.locator("label").filter({ has: protectedRadio });
    await expect(card).toHaveCSS("box-shadow", /0px 0px 0px 3px/);
    await expect(protectedRadio).not.toHaveCSS("box-shadow", /0px 0px 0px 3px/);
  });
});
