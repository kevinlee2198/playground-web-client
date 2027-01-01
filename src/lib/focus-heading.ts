import { isFocusLost } from "./focused-control";

function focusable(element: HTMLElement | null) {
  if (element) element.tabIndex = -1;
  return element;
}

export function focusableHeading(id: string): HTMLElement | null {
  return focusable(document.getElementById(id));
}

export function focusHeading(id: string): void {
  focusableHeading(id)?.focus();
}

export function focusPageTitle(): void {
  const main = document.getElementById("main-content");
  focusable(main?.querySelector("h1") ?? main)?.focus();
}

export function focusPageTitleIfLost(): void {
  if (isFocusLost()) focusPageTitle();
}
