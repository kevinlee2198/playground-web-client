import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { RollingScore } from "@/components/game/score/rolling-score";

describe("RollingScore", () => {
  it("shows a value that is not a number without rendering again and again", () => {
    const { rerender } = render(<RollingScore value={NaN} />);

    rerender(<RollingScore value={NaN} />);

    expect(screen.getByText("NaN")).toBeInTheDocument();
  });
});
