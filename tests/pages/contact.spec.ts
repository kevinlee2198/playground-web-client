import { test, expect } from "../fixtures/test-fixtures";

test("a visitor reads where to write, what not to send, and the rules", async ({
  unauthenticatedPage: page,
}) => {
  await page.goto("/en/resource/contact");

  await expect(page.getByRole("heading", { level: 1, name: "Contact and reports" })).toBeVisible();
  await expect(page.getByRole("link", { name: "playgroundsocool@gmail.com" })).toHaveAttribute(
    "href",
    "mailto:playgroundsocool@gmail.com",
  );
  await expect(page.getByText("Do not send us the picture.")).toBeVisible();

  await page.getByRole("link", { name: "our rules" }).click();

  await expect(page.getByRole("heading", { level: 1, name: "Our rules" })).toBeVisible();
  await expect(page.getByText("Do you think we made a mistake?")).toBeVisible();
  await expect(page.getByRole("link", { name: "Write to us" })).toHaveAttribute(
    "href",
    "mailto:playgroundsocool@gmail.com",
  );
});
