import { fireEvent, screen, within } from "@testing-library/react";

export async function pickOption(label: string, option: string) {
  const field = screen.getByText(label).closest<HTMLElement>('[data-slot="field"]')!;
  fireEvent.click(within(field).getByRole("combobox"));
  const choice = await screen.findByRole("option", { name: option });
  fireEvent.pointerDown(choice, { pointerType: "mouse" });
  fireEvent.click(choice);
}
