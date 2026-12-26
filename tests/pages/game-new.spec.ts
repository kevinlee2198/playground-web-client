import { CreateGameDocument } from "@/app/[locale]/game/game-lifecycle.generated";
import type { CreateGameInput } from "@/graphql/inputs.generated";
import type { Page } from "@playwright/test";
import { answerGamePage } from "../fixtures/game-answers";
import { answer } from "../fixtures/graphql-mock";
import { openWithoutSession } from "../fixtures/sign-in-state";
import { test, expect } from "../fixtures/test-fixtures";

async function choose(page: Page, placeholder: string, option: string) {
  await page.getByPlaceholder(placeholder).click();
  await page.getByRole("option", { name: option, exact: true }).click();
}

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

  test("authenticated: a changed sport asks for its format and leaves out the old settings", async ({
    authenticatedPage,
    next,
  }) => {
    const sent: CreateGameInput[] = [];
    answerGamePage(next);
    next.onFetch(
      answer(CreateGameDocument, ({ input }) => {
        sent.push(input);
        return {
          data: { createGame: { __typename: "CreateGameResponse" as const, game: { id: "game-1" } } },
        };
      }),
    );
    await authenticatedPage.setViewportSize({ width: 390, height: 844 });
    await authenticatedPage.goto("/en/game");
    await choose(authenticatedPage, "Select a sport", "Pickleball");
    await choose(authenticatedPage, "Select a format", "Doubles");
    await authenticatedPage.getByRole("button", { name: "Advanced Options" }).click();
    await authenticatedPage.getByRole("switch", { name: "Win by Two" }).click();
    await choose(authenticatedPage, "Select a sport", "Volleyball");
    const create = authenticatedPage.getByRole("button", { name: "Create Game" });
    await create.click();

    const complaint = authenticatedPage.getByRole("main").getByRole("alert");
    await expect(complaint).toHaveText("Select a format");
    await expect(authenticatedPage.getByRole("combobox", { name: /^Format/ })).toBeFocused();
    await expect(complaint).toBeInViewport({ ratio: 1 });
    await choose(authenticatedPage, "Select a format", "Beach");
    await expect(complaint).toHaveCount(0);
    await create.click();

    await expect(authenticatedPage).toHaveURL(/\/game\/game-1$/);
    await expect(authenticatedPage.getByRole("button", { name: "Start Game" })).toBeVisible();
    expect(sent.map(({ volleyball }) => volleyball?.metadata)).toEqual([{ format: "BEACH" }]);
  });

  test("authenticated: a wrong number in the folded options is shown where it was typed", async ({
    authenticatedPage,
  }) => {
    await authenticatedPage.setViewportSize({ width: 390, height: 844 });
    await authenticatedPage.goto("/en/game");
    await choose(authenticatedPage, "Select a sport", "Baseball");
    const options = authenticatedPage.getByRole("button", { name: "Advanced Options" });
    await options.click();
    const innings = authenticatedPage.getByRole("spinbutton", { name: "Number of Innings" });
    await innings.pressSequentially("1e");
    await options.click();
    await expect(innings).toHaveCount(0);
    await authenticatedPage.getByRole("button", { name: "Create Game" }).click();

    await expect(innings).toBeFocused();
    const complaint = authenticatedPage.getByRole("main").getByRole("alert");
    await expect(complaint).toHaveText("Enter a whole number above 0.");
    await expect(complaint).toBeInViewport({ ratio: 1 });
  });
});
