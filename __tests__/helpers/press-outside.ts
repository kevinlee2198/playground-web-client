import { fireEvent } from "@testing-library/react";

export function pressOutsideDialog() {
  const overlay = document.querySelector('[data-slot="dialog-overlay"]')!;
  fireEvent.pointerDown(overlay, { pointerType: "mouse" });
  fireEvent.mouseDown(overlay);
  fireEvent.click(overlay);
}
