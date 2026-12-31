import type { Page } from "@playwright/test";

export function hydrationErrors(page: Page) {
  const errors: string[] = [];
  const keep = (text: string) => {
    if (/hydrat/i.test(text)) errors.push(text);
  };
  page.on("console", (message) => {
    if (message.type() === "error") keep(message.text());
  });
  page.on("pageerror", ({ message }) => keep(message));
  return errors;
}
