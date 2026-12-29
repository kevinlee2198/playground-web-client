import { describe, expect, it } from "vitest";
import { rollPlan, type RollCell } from "@/features/game/rolling";

function cell(from: string, to: string, direction: RollCell["direction"]): RollCell {
  return { from, to, direction };
}

describe("rollPlan", () => {
  it.each<[string, string, string, RollCell[]]>([
    ["a rising digit rolls up", "3", "4", [cell("3", "4", "up")]],
    ["a falling digit rolls down", "4", "3", [cell("4", "3", "down")]],
    [
      "unchanged digits stay",
      "105",
      "106",
      [cell("1", "1", "up"), cell("0", "0", "up"), cell("5", "6", "up")],
    ],
    [
      "every changed digit rolls in the direction of the number",
      "19",
      "20",
      [cell("1", "2", "up"), cell("9", "0", "up")],
    ],
    [
      "a new leading digit slides in going from 9 to 10",
      "9",
      "10",
      [cell("", "1", "up"), cell("9", "0", "up")],
    ],
    [
      "a leading digit slides out going from 10 to 9",
      "10",
      "9",
      [cell("1", "", "down"), cell("0", "9", "down")],
    ],
    [
      "99 to 100 adds a digit and rolls the rest",
      "99",
      "100",
      [cell("", "1", "up"), cell("9", "0", "up"), cell("9", "0", "up")],
    ],
    [
      "a number falling below zero gains a minus sign",
      "2",
      "-3",
      [cell("", "-", "down"), cell("2", "3", "down")],
    ],
    [
      "a negative number rising to a positive one loses the minus sign",
      "\u22123",
      "2",
      [cell("\u2212", "", "up"), cell("3", "2", "up")],
    ],
    [
      "a negative number falling further rolls down",
      "-1",
      "-2",
      [cell("-", "-", "down"), cell("1", "2", "down")],
    ],
    [
      "each side of a pair rolls on its own",
      "3/5",
      "4/10",
      [
        cell("3", "4", "up"),
        cell("/", "/", "up"),
        cell("", "1", "up"),
        cell("5", "0", "up"),
      ],
    ],
    [
      "a dash between two numbers is not a minus sign",
      "6-4",
      "6-5",
      [cell("6", "6", "up"), cell("-", "-", "up"), cell("4", "5", "up")],
    ],
    [
      "a decimal number keeps its suffix",
      "45.5%",
      "50.0%",
      [
        cell("4", "5", "up"),
        cell("5", "0", "up"),
        cell(".", ".", "up"),
        cell("5", "0", "up"),
        cell("%", "%", "up"),
      ],
    ],
    [
      "text of a different shape changes as one piece",
      "6-4",
      "7-6(5)",
      [cell("6-4", "7-6(5)", "up")],
    ],
  ])("%s", (_, from, to, expected) => {
    expect(rollPlan(from, to)).toEqual(expected);
  });

  it("has no plan when the text is the same", () => {
    expect(rollPlan("12", "12")).toBeNull();
    expect(rollPlan("3/5", "3/5")).toBeNull();
  });
});
