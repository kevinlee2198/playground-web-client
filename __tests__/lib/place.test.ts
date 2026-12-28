import { describe, expect, it } from "vitest";
import { formatAddress, formatPlace } from "@/lib/place";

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

describe("formatPlace", () => {
  const address = { city: "Springfield", country: "US" };

  it.each([
    ["a name and an address", { name: "Test Park", address }, "Test Park, Springfield, US"],
    ["an address alone", { name: null, address }, "Springfield, US"],
    ["a name alone", { name: "Mike's garage", address: null }, "Mike's garage"],
  ])("shows %s", (_what, place, text) => {
    expect(formatPlace(place)).toBe(text);
  });
});
