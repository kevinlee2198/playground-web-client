import { act, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Calendar } from "@/components/ui/calendar";

function december() {
  return <Calendar mode="single" defaultMonth={new Date(2026, 11, 16)} />;
}

describe("Calendar", () => {
  it("keeps the focus on the button of the next month when its parent renders again", () => {
    const { rerender } = render(december());
    const button = screen.getByRole("button", { name: /next month/i });
    act(() => button.focus());

    rerender(december());

    expect(button).toHaveFocus();
  });

  it("keeps the elements of its buttons when its parent renders again", () => {
    const { rerender } = render(december());
    const buttons = screen.getAllByRole("button");

    rerender(december());

    screen.getAllByRole("button").forEach((button, index) => expect(button).toBe(buttons[index]));
  });
});
