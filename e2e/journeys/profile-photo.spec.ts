import { expect, test } from "@playwright/test";
import { accountMenu } from "../../tests/fixtures/app-bar";
import { pngFile } from "../../tests/fixtures/upload-answers";
import { makePerson } from "../helpers/people";
import { signIn } from "../helpers/sign-in";

test("a profile photo is uploaded and really drawn", { tag: "@engines" }, async ({ page }) => {
  const person = await makePerson("Ann");
  const main = page.locator("#main-content");
  const picture = main.getByRole("img", { name: person.username });
  const preview = page.getByRole("dialog", { name: "Upload Profile Picture" });
  const refusal = page.locator('[data-slot="toast"]');

  await page.goto("/en/games");
  await signIn(page, person);
  await accountMenu(page).click();
  await page.getByRole("menuitem", { name: "View Profile" }).click();
  await expect(main.getByRole("heading", { name: person.username, level: 1 })).toBeVisible();
  await expect(picture).toHaveCount(0);

  await main.locator('input[type="file"]').setInputFiles(pngFile("photo.png"));
  await preview.getByRole("button", { name: "Upload" }).click();
  await expect(
    main.getByRole("button", { name: "Remove photo" }).or(refusal),
    "asking for an address, sending the file and confirming it should end",
  ).toBeVisible({ timeout: 30_000 });
  expect(await refusal.allInnerTexts(), "the app should not refuse the photo").toEqual([]);
  await expect(preview).toBeHidden();

  await page.reload();
  await expect
    .poll(
      () => picture.evaluateAll((images: HTMLImageElement[]) => images.map((i) => i.naturalWidth)),
      "the photo should be drawn, one pixel wide",
    )
    .toEqual([1]);
});
