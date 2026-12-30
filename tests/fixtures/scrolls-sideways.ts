import type { Page } from "@playwright/test";

export function scrollsSideways(page: Page) {
  return page.evaluate(() => {
    const boxes = [document.documentElement, ...document.querySelectorAll("main *")];
    return boxes.some((box) => {
      const { overflowX } = getComputedStyle(box);
      const canScroll = box === document.documentElement || overflowX === "auto";
      return canScroll && box.scrollWidth > box.clientWidth;
    });
  });
}
