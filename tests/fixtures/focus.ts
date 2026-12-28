import { expect, type Locator } from "@playwright/test";

export async function expectToKeepFocus(control: Locator) {
  await control.evaluate(async () => {
    for (let frame = 0; frame < 3; frame++) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
    }
  });
  await expect(control).toBeFocused();
}
