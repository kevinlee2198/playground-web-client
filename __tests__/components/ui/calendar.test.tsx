import { act, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Calendar } from "@/components/ui/calendar";

function december() {
  return <Calendar mode="single" defaultMonth={new Date(2026, 11, 16)} />;
}

describe("Calendar", () => {
  it.each([/next month/i, /December 16th, 2026/])(
    "keeps the focus on %s when its parent renders again",
    (name) => {
      const { rerender } = render(december());
      const button = screen.getByRole("button", { name });
      act(() => button.focus());

      rerender(december());

      expect(button).toBeInTheDocument();
      expect(button).toHaveFocus();
    },
  );

  it("keeps the elements of the days when its parent renders again", () => {
    const { rerender } = render(december());
    const grid = screen.getByRole("grid");
    const days = screen.getAllByRole("gridcell");

    rerender(december());

    expect(screen.getByRole("grid")).toBe(grid);
    screen.getAllByRole("gridcell").forEach((day, index) => expect(day).toBe(days[index]));
  });
});
