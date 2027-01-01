import { fireEvent, screen, within } from "@testing-library/react";

export async function pickDay(label: RegExp, name: RegExp) {
  fireEvent.click(screen.getByRole("button", { name: label }));
  const calendar = await screen.findByRole("grid");
  fireEvent.click(within(calendar).getByRole("button", { name }));
}
