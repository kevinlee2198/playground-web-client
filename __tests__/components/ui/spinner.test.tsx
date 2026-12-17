import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Spinner } from "@/components/ui/spinner";

describe("Spinner", () => {
  it("is decorative: hidden from assistive technology, with no role", () => {
    const { container } = render(<Spinner />);

    const spinner = container.querySelector("[data-slot=spinner]");
    expect(spinner).toHaveAttribute("aria-hidden", "true");
    expect(spinner).not.toHaveAttribute("role");
  });
});
