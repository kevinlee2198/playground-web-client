import { describe, expect, it } from "vitest";
import { formatAddress } from "@/lib/place";

describe("formatAddress", () => {
  it("joins all present address parts with commas", () => {
    expect(
      formatAddress({
        street: "123 Main St",
        city: "Springfield",
        state: "IL",
        postalCode: "62701",
        country: "US",
      }),
    ).toBe("123 Main St, Springfield, IL, 62701, US");
  });

  it("omits null fields", () => {
    expect(
      formatAddress({
        street: null,
        city: "Springfield",
        state: null,
        postalCode: null,
        country: "US",
      }),
    ).toBe("Springfield, US");
  });
});
