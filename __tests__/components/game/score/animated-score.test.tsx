import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AnimatedScore } from "@/components/game/score/animated-score";

const animate = vi.fn(function (this: Element): Animation {
  const fake: Partial<Animation> = {
    finished: new Promise(() => {}),
    finish: () => {},
    cancel: () => {},
  };
  return fake as Animation;
});

function emulateReducedMotion(reduce: boolean): void {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: reduce && query === "(prefers-reduced-motion: reduce)",
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}

function pulseBlock(): HTMLElement | null {
  return document.querySelector(".animate-score-bg-pulse");
}

beforeEach(async () => {
  animate.mockClear();
  Element.prototype.animate = animate;
  emulateReducedMotion(false);
  await new Promise((resolve) => requestAnimationFrame(resolve));
});

afterEach(() => {
  vi.unstubAllGlobals();
  Reflect.deleteProperty(Element.prototype, "animate");
});

describe("AnimatedScore", () => {
  it("shows the score, or a dash when there is none, without motion on first render", () => {
    const { unmount } = render(<AnimatedScore value={9} winning={false} scoreClass="text-3xl" />);

    expect(screen.getByText("9")).toHaveClass("min-w-[2ch]", "text-center", "tabular-nums");
    expect(animate).not.toHaveBeenCalled();
    expect(pulseBlock()).toBeNull();

    unmount();
    render(<AnimatedScore value={null} winning={false} scoreClass="text-3xl" />);
    expect(screen.getByText("-")).toBeInTheDocument();
  });

  it("rolls the number and pulses the block once when the score changes", () => {
    const { rerender } = render(<AnimatedScore value={9} winning={false} scoreClass="text-3xl" />);

    rerender(<AnimatedScore value={10} winning={false} scoreClass="text-3xl" />);

    const rolled = animate.mock.contexts.map((element) => element.getAttribute("data-roll"));
    expect(rolled.toSorted()).toEqual(["in-up", "in-up", "out-up"]);
    expect(screen.getByText("10")).toBeInTheDocument();
    expect(document.querySelectorAll(".animate-score-bg-pulse")).toHaveLength(1);
  });

  it("neither rolls nor pulses under reduced motion", () => {
    emulateReducedMotion(true);
    const { rerender } = render(<AnimatedScore value={9} winning={false} scoreClass="text-3xl" />);

    rerender(<AnimatedScore value={10} winning={false} scoreClass="text-3xl" />);

    expect(animate).not.toHaveBeenCalled();
    expect(pulseBlock()).toBeNull();
    expect(screen.getByText("10").children).toHaveLength(0);
  });
});
