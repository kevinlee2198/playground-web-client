import type { Locator } from "@playwright/test";
import { expect } from "./test-fixtures";

export async function waitUntilLive(control: Locator) {
  await expect
    .poll(() =>
      control.evaluate((element) =>
        Object.keys(element).some((key) => key.startsWith("__reactProps")),
      ),
    )
    .toBe(true);
}
