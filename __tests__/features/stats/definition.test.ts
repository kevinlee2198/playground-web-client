import { ratio } from "@/features/stats/definition";
import { describe, expect, it } from "vitest";

describe("ratio", () => {
  it("divides two values", () => {
    expect(ratio(3, 4)).toBe(0.75);
  });

  it("has no value when either side is missing or the denominator is zero", () => {
    expect(ratio(null, 4)).toBeNull();
    expect(ratio(3, null)).toBeNull();
    expect(ratio(3, 0)).toBeNull();
  });
});
