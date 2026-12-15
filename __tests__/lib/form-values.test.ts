import { describe, expect, it } from "vitest";
import { sameFormValues } from "@/lib/form-values";

describe("sameFormValues", () => {
  it("treats null and undefined as the same, and as different from any value", () => {
    expect(sameFormValues(null, undefined)).toBe(true);
    expect(sameFormValues(undefined, "BASEBALL")).toBe(false);
    expect(sameFormValues(null, 0)).toBe(false);
  });

  it("compares Dates by time", () => {
    expect(
      sameFormValues(new Date("2026-12-14T15:30:45.123Z"), new Date("2026-12-14T15:30:45.123Z")),
    ).toBe(true);
    expect(
      sameFormValues(new Date("2026-12-14T15:30:45.123Z"), new Date("2026-12-14T15:30:45.124Z")),
    ).toBe(false);
  });

  it("never equals a Date to a non-Date", () => {
    const date = new Date("2026-12-14T15:30:45.123Z");

    expect(sameFormValues(date, date.toISOString())).toBe(false);
    expect(sameFormValues(date, date.getTime())).toBe(false);
  });

  it("compares objects key by key, ignoring keys that are undefined on one side", () => {
    expect(sameFormValues({ a: 1, b: undefined }, { a: 1 })).toBe(true);
    expect(
      sameFormValues({ location: { city: "Austin" } }, { location: { city: "Austin" } }),
    ).toBe(true);
    expect(
      sameFormValues({ location: { city: "Austin" } }, { location: { city: "Boston" } }),
    ).toBe(false);
  });

  it("keeps false different from undefined", () => {
    expect(sameFormValues({ winByTwo: false }, { winByTwo: undefined })).toBe(false);
  });

  it("compares arrays index by index, so length and order count", () => {
    expect(sameFormValues([1, 2], [1, 2])).toBe(true);
    expect(sameFormValues([1], [1, 2])).toBe(false);
    expect(sameFormValues([1, 2], [1])).toBe(false);
    expect(sameFormValues([1, 2], [2, 1])).toBe(false);
  });

  it("compares anything that is not plain data by identity, and never equals an array to an object", () => {
    const file = new File(["a"], "a.txt");
    expect(sameFormValues(file, file)).toBe(true);
    expect(sameFormValues(file, new File(["b"], "b.txt"))).toBe(false);
    expect(sameFormValues(new Map(), new Map())).toBe(false);
    expect(sameFormValues([], {})).toBe(false);
  });
});
