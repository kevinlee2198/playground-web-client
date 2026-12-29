import { expect, test } from "@playwright/test";
import { accountMenu } from "../../tests/fixtures/app-bar";
import { makePerson } from "../helpers/people";
import { turnedPhotoWithPosition } from "../helpers/photo";
import { signIn } from "../helpers/sign-in";

test("a profile photo is drawn the right way up, and no longer says where it was taken", { tag: "@engines" }, async ({ page }) => {
  const person = await makePerson("Ann");
  const { file, position } = turnedPhotoWithPosition();
  expect(file.buffer.includes(position), "the photo that is sent should say where it was taken").toBe(true);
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

  await main.locator('input[type="file"]').setInputFiles(file);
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
      () =>
        picture.evaluateAll((images: HTMLImageElement[]) =>
          images.map(({ naturalWidth, naturalHeight }) => [naturalWidth, naturalHeight]),
        ),
      "the photo should be drawn upright, 8 pixels wide and 16 high",
    )
    .toEqual([[8, 16]]);

  const address = await picture.evaluate((image: HTMLImageElement) => image.currentSrc);
  const stored = await fetch(address);
  expect(stored.status, "the drawn photo should be read from storage").toBe(200);
  const bytes = Buffer.from(await stored.arrayBuffer());
  expect(bytes.includes(position), "the stored photo should not say where it was taken").toBe(false);
});
