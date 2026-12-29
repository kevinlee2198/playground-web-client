import { allowedText, textOfValue, valueOfText } from "@/components/game/stats-grid/entered-text";
import { describe, expect, it } from "vitest";

describe("the text of a count", () => {
  it.each([
    ["", "", null],
    ["12", "12", 12],
    ["007", "007", 7],
    ["1234", "1234", 1234],
    [" 1 2 ", "12", 12],
    ["-5", "5", 5],
    ["1.5", "15", 15],
    ["4e2x", "42", 42],
  ])("takes %j as %j, the value %j", (typed, allowed, value) => {
    expect(allowedText(typed, "count")).toBe(allowed);
    expect(valueOfText(allowed)).toBe(value);
  });
});

describe("the text of signed yards", () => {
  it.each([
    ["", "", null],
    ["-", "-", undefined],
    ["-12", "-12", -12],
    ["\u221212", "-12", -12],
    ["\u201312", "-12", -12],
    [" - 1 2", "-12", -12],
    ["--5", "-5", -5],
    ["1-2", "12", 12],
    ["1.5", "15", 15],
  ])("takes %j as %j, the value %j", (typed, allowed, value) => {
    expect(allowedText(typed, "signedYards")).toBe(allowed);
    expect(valueOfText(allowed)).toBe(value);
  });
});

describe("the text of innings", () => {
  it.each([
    ["", "", null],
    [".", ".", undefined],
    ["6", "6", 6],
    ["6.", "6.", 6],
    [".2", ".2", 0.2],
    ["6,1", "6.1", 6.1],
    [" 6 . 2 ", "6.2", 6.2],
    ["6.25", "6.2", 6.2],
    ["6.1.2", "6.1", 6.1],
    ["-6.3", "6.3", 6.3],
  ])("takes %j as %j, the value %j", (typed, allowed, value) => {
    expect(allowedText(typed, "innings")).toBe(allowed);
    expect(valueOfText(allowed)).toBe(value);
  });
});

it.each([
  [null, ""],
  [0, "0"],
  [12, "12"],
  [-12, "-12"],
  [6, "6"],
  [6.2, "6.2"],
])("starts the field of %j with %j", (value, text) => {
  expect(textOfValue(value)).toBe(text);
  expect(valueOfText(text)).toBe(value);
});
