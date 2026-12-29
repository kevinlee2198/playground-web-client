import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string, values?: Record<string, unknown>) => {
    if (key === "game.discover.distancePresets.miles")
      return `${values?.distance} mi`;
    if (key === "game.discover.distancePresets.label") return "Distance";
    return key;
  },
}));

import { DistancePresets } from "@/features/find-games/distance-presets";

describe("DistancePresets", () => {
  it("renders all preset buttons", () => {
    render(<DistancePresets selected={25} onSelect={() => {}} />);
    expect(screen.getByText("5 mi")).toBeInTheDocument();
    expect(screen.getByText("10 mi")).toBeInTheDocument();
    expect(screen.getByText("25 mi")).toBeInTheDocument();
    expect(screen.getByText("50 mi")).toBeInTheDocument();
  });

  it("says which preset is selected", () => {
    render(<DistancePresets selected={25} onSelect={() => {}} />);
    expect(screen.getByRole("button", { pressed: true })).toHaveTextContent("25 mi");
  });

  it("calls onSelect when a preset is clicked", () => {
    const onSelect = vi.fn();
    render(<DistancePresets selected={25} onSelect={onSelect} />);
    fireEvent.click(screen.getByText("10 mi"));
    expect(onSelect).toHaveBeenCalledWith(10);
  });
});
