import { isFocusLost } from "./focused-control";

function focusText(element: HTMLElement | null) {
  if (!element) return;
  element.tabIndex = -1;
  element.focus();
}

export function focusHeading(id: string): void {
  focusText(document.getElementById(id));
}

export function focusPageTitleIfLost(): void {
  if (!isFocusLost()) return;
  const main = document.getElementById("main-content");
  focusText(main?.querySelector("h1") ?? main);
}
