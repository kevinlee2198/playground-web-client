import { useLongPress } from "@/components/game/stats-grid/use-long-press";
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const onLongPress = vi.fn();
const onClick = vi.fn();

function Pressable() {
  return (
    <div {...useLongPress(onLongPress)}>
      <button onClick={onClick}>Press</button>
    </div>
  );
}

function press(ms: number, pointerType = "touch") {
  const button = screen.getByRole("button");
  fireEvent(
    button,
    Object.assign(new MouseEvent("pointerdown", { bubbles: true }), { pointerType }),
  );
  vi.advanceTimersByTime(ms);
  fireEvent.pointerUp(button);
}

function click(detail: number) {
  fireEvent.click(screen.getByRole("button"), { detail });
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  render(<Pressable />);
});

afterEach(() => {
  vi.useRealTimers();
});

it("swallows the pointer's click after a long press, once", () => {
  press(500);
  expect(onLongPress).toHaveBeenCalledExactlyOnceWith(screen.getByRole("button"));

  click(1);
  expect(onClick).not.toHaveBeenCalled();
  click(1);
  expect(onClick).toHaveBeenCalledTimes(1);
});

it("never swallows a click that no pointer made", () => {
  press(500);

  click(0);

  expect(onClick).toHaveBeenCalledTimes(1);
});

it.each([
  ["a tap", 100, "touch"],
  ["a held mouse button", 900, "mouse"],
])("leaves %s alone", (_what, ms, pointerType) => {
  press(ms, pointerType);
  click(1);

  expect(onLongPress).not.toHaveBeenCalled();
  expect(onClick).toHaveBeenCalledTimes(1);
});
