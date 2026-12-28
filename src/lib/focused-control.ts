export function focusedControl(): Element | null {
  const focused = document.activeElement;
  const menuButtonId = focused?.closest("[role=menu]")?.getAttribute("aria-labelledby");
  return menuButtonId ? document.getElementById(menuButtonId) : focused;
}
