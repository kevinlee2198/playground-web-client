import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import { RollingNumber } from "@/components/game/rolling-number";
import { emulateReducedMotion } from "../../helpers/reduced-motion";

interface StartedAnimation {
  element: Element;
  keyframes: Keyframe[];
  options: KeyframeAnimationOptions;
  finish: Mock<() => void>;
  cancel: Mock<() => void>;
}

let started: StartedAnimation[] = [];

function stubAnimate(): void {
  Element.prototype.animate = function (
    this: Element,
    keyframes: Keyframe[] | PropertyIndexedKeyframes | null,
    options?: number | KeyframeAnimationOptions,
  ): Animation {
    const { promise, resolve, reject } = Promise.withResolvers<Animation>();
    promise.catch(() => {});
    const finish = vi.fn(() => resolve(animation));
    const cancel = vi.fn(() => reject(new DOMException("Aborted", "AbortError")));
    const fake: Partial<Animation> = { finished: promise, finish, cancel };
    const animation = fake as Animation;
    started.push({
      element: this,
      keyframes: keyframes as Keyframe[],
      options: options as KeyframeAnimationOptions,
      finish,
      cancel,
    });
    return animation;
  };
}

async function finishAll(): Promise<void> {
  await act(async () => {
    for (const animation of started) animation.finish();
  });
}

function rollingOf(motion: string): string[] {
  return started
    .filter((animation) => animation.element.getAttribute("data-roll") === motion)
    .map((animation) => animation.element.textContent ?? "");
}

function verticalTravelOf(digit: string): number[] {
  const animation = started.find((candidate) => candidate.element.textContent === digit);
  return (animation?.keyframes ?? []).map((frame) =>
    Number(/translateY\((-?\d+)%?\)/.exec(String(frame.transform))?.[1]),
  );
}

beforeEach(async () => {
  started = [];
  stubAnimate();
  emulateReducedMotion(false);
  await new Promise((resolve) => requestAnimationFrame(resolve));
});

afterEach(() => {
  vi.unstubAllGlobals();
  Reflect.deleteProperty(Element.prototype, "animate");
});

describe("RollingNumber", () => {
  it("renders plain text and does not roll on first render", () => {
    render(<RollingNumber value={9} text="9" rollKey={0} />);

    const root = screen.getByText("9");
    expect(root.children).toHaveLength(0);
    expect(started).toHaveLength(0);
  });

  it("rolls only the changed digits, upwards, when the number rises on a new rollKey", () => {
    const { rerender } = render(<RollingNumber value={105} text="105" rollKey={0} />);

    rerender(<RollingNumber value={106} text="106" rollKey={1} />);

    expect(rollingOf("in-up")).toEqual(["6"]);
    expect(rollingOf("out-up")).toEqual(["5"]);
    expect(started).toHaveLength(2);
    expect(verticalTravelOf("6")).toEqual([100, 0]);
    expect(verticalTravelOf("5")).toEqual([0, -100]);
    for (const animation of started) {
      expect(animation.options.duration).toBe(400);
      for (const frame of animation.keyframes) {
        expect(Object.keys(frame).toSorted()).toEqual(["opacity", "transform"]);
      }
    }
  });

  it("rolls downwards when the number falls, and slides a dropped digit out", () => {
    const { rerender } = render(<RollingNumber value={10} text="10" rollKey={0} />);

    rerender(<RollingNumber value={9} text="9" rollKey={1} />);

    expect(rollingOf("out-down")).toEqual(["1", "0"]);
    expect(rollingOf("in-down")).toEqual(["9"]);
    expect(verticalTravelOf("9")).toEqual([-100, 0]);
    expect(verticalTravelOf("0")).toEqual([0, 100]);
    expect(verticalTravelOf("1")).toEqual([0, 100]);
  });

  it("slides a new digit in when the number gains one", () => {
    const { rerender } = render(<RollingNumber value={9} text="9" rollKey={0} />);

    rerender(<RollingNumber value={10} text="10" rollKey={1} />);

    expect(rollingOf("in-up")).toEqual(["1", "0"]);
    expect(rollingOf("out-up")).toEqual(["9"]);
  });

  it("returns to plain, visible text once the roll ends", async () => {
    const { rerender } = render(<RollingNumber value={9} text="9" rollKey={0} />);
    rerender(<RollingNumber value={10} text="10" rollKey={1} />);
    expect(screen.getByText("10").className).toContain("text-fill-color:transparent");

    await finishAll();

    const root = screen.getByText("10");
    expect(root.children).toHaveLength(0);
    expect(root.className).not.toContain("text-fill-color:transparent");
  });

  it("settles on plain, visible text when something else cancels the roll", async () => {
    const { rerender } = render(<RollingNumber value={9} text="9" rollKey={0} />);
    rerender(<RollingNumber value={10} text="10" rollKey={1} />);

    await act(async () => {
      started[0].cancel();
    });

    const root = screen.getByText("10");
    expect(root.children).toHaveLength(0);
    expect(root.className).not.toContain("text-fill-color:transparent");
  });

  it("keeps the rolling digits out of a text selection", () => {
    const { container, rerender } = render(<RollingNumber value={9} text="9" rollKey={0} />);

    rerender(<RollingNumber value={10} text="10" rollKey={1} />);

    expect(container.querySelector("[aria-hidden='true']")).toHaveClass("select-none");
  });

  it("renders a value that is not a number without rendering again and again", () => {
    const { rerender } = render(<RollingNumber value={NaN} text="" rollKey={0} />);

    rerender(<RollingNumber value={NaN} text="" rollKey={0} />);

    expect(started).toHaveLength(0);
  });

  it("gives screen readers the final value once, in the same text node throughout", async () => {
    const { container, rerender } = render(<RollingNumber value={9} text="9" rollKey={0} />);
    const root = container.firstElementChild;
    const textNode = root?.firstChild;

    rerender(<RollingNumber value={10} text="10" rollKey={1} />);

    expect(screen.getAllByText("10")).toEqual([root]);
    expect(root?.firstChild).toBe(textNode);
    expect(root?.querySelector("[aria-hidden='true']")).not.toBeNull();
    expect(root?.querySelectorAll("[data-roll]").length).toBeGreaterThan(0);
    for (const element of root?.querySelectorAll("[data-roll]") ?? []) {
      expect(element.closest("[aria-hidden='true']")).not.toBeNull();
    }

    await finishAll();

    expect(root?.firstChild).toBe(textNode);
    expect(root?.childNodes).toHaveLength(1);
  });

  it("does not roll when the text changes without a new rollKey", () => {
    const { rerender } = render(<RollingNumber value={9} text="9" rollKey={0} />);

    rerender(<RollingNumber value={10} text="10" rollKey={0} />);

    expect(started).toHaveLength(0);
    expect(screen.getByText("10").children).toHaveLength(0);
  });

  it("ends a roll at once when the text changes without a new rollKey", () => {
    const { rerender } = render(<RollingNumber value={9} text="9" rollKey={0} />);
    rerender(<RollingNumber value={10} text="10" rollKey={1} />);
    const firstRoll = [...started];

    rerender(<RollingNumber value={12} text="12" rollKey={1} />);

    for (const animation of firstRoll) expect(animation.cancel).toHaveBeenCalled();
    expect(started).toHaveLength(firstRoll.length);
    expect(screen.getByText("12").children).toHaveLength(0);
  });

  it("does not roll under reduced motion", () => {
    emulateReducedMotion(true);
    const { rerender } = render(<RollingNumber value={9} text="9" rollKey={0} />);

    rerender(<RollingNumber value={10} text="10" rollKey={1} />);

    expect(started).toHaveLength(0);
    expect(screen.getByText("10").children).toHaveLength(0);
  });

  it("fades a value into an empty cell instead of rolling it", () => {
    const { container, rerender } = render(<RollingNumber value={null} text="" rollKey={0} />);

    rerender(<RollingNumber value={5} text="5" rollKey={1} />);

    expect(started).toHaveLength(1);
    expect(started[0].element).toBe(container.firstElementChild);
    expect(started[0].keyframes).toEqual([{ opacity: 0 }, { opacity: 1 }]);
    expect(screen.getByText("5").children).toHaveLength(0);
  });

  it("fades a yes/no tick instead of rolling it", () => {
    const { container, rerender } = render(<RollingNumber value={false} text="" rollKey={0} />);

    rerender(<RollingNumber value={true} text="✓" rollKey={1} />);

    expect(started).toHaveLength(1);
    expect(started[0].element).toBe(container.firstElementChild);
    expect(started[0].keyframes).toEqual([{ opacity: 0 }, { opacity: 1 }]);
  });

  it("heads for the newest value from the last true one when the number changes mid-roll", async () => {
    const { container, rerender } = render(<RollingNumber value={9} text="9" rollKey={0} />);
    rerender(<RollingNumber value={10} text="10" rollKey={1} />);
    const firstRoll = [...started];

    rerender(<RollingNumber value={11} text="11" rollKey={2} />);

    for (const animation of firstRoll) expect(animation.cancel).toHaveBeenCalled();
    await act(async () => {});
    expect(container.querySelector("[aria-hidden='true']")).not.toBeNull();
    const secondRoll = started.slice(firstRoll.length);
    expect(secondRoll.map((animation) => animation.element.textContent)).toEqual(["1", "0"]);
    expect(secondRoll.map((animation) => animation.element.getAttribute("data-roll"))).toEqual([
      "in-up",
      "out-up",
    ]);

    await act(async () => {
      for (const animation of secondRoll) animation.finish();
    });

    const root = screen.getByText("11");
    expect(root.children).toHaveLength(0);
  });

  it("starts at most 60 rolls in one frame and lands the rest on their value at once", async () => {
    const keys = Array.from({ length: 61 }, (_, i) => i);
    const { container, rerender } = render(
      <>
        {keys.map((key) => (
          <RollingNumber key={key} value={1} text="1" rollKey={0} />
        ))}
      </>,
    );

    await act(async () => {
      rerender(
        <>
          {keys.map((key) => (
            <RollingNumber key={key} value={2} text="2" rollKey={1} />
          ))}
        </>,
      );
    });

    expect(started).toHaveLength(61 * 2);
    expect(started.filter((animation) => animation.finish.mock.calls.length > 0)).toHaveLength(2);
    expect(container.querySelectorAll("[aria-hidden='true']")).toHaveLength(60);
  });
});
