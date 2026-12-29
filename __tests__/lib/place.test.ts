import { describe, expect, it } from "vitest";
import { formatAddress, formatPlace, placeInputOf, placeLines } from "@/lib/place";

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

describe("placeLines", () => {
  const address = {
    street: "9 Side Street",
    city: "Springfield",
    state: "IL",
    postalCode: "62701",
    country: "US",
  };

  it.each([
    [
      "a named place",
      { name: "Test Park", address },
      { title: "Test Park", whereabouts: "Springfield, IL · 9 Side Street" },
    ],
    [
      "a street address",
      { name: null, address },
      { title: "9 Side Street", whereabouts: "Springfield, IL" },
    ],
    [
      "a town",
      { name: null, address: { city: "Springfield", state: "IL", country: "US" } },
      { title: "Springfield", whereabouts: "IL" },
    ],
    [
      "a town of a country without states",
      { name: null, address: { city: "Lisbon", country: "Portugal" } },
      { title: "Lisbon", whereabouts: "Portugal" },
    ],
    ["words typed by hand", { name: "Mike's garage" }, { title: "Mike's garage", whereabouts: "" }],
  ])("names %s and says below where it is", (_what, place, lines) => {
    expect(placeLines(place)).toEqual(lines);
  });
});

describe("placeInputOf", () => {
  const own = {
    name: "Test Park",
    address: { city: "Springfield", country: "US" },
    coordinates: { latitude: 39.8, longitude: -89.6 },
  };

  it.each([
    [
      "a venue by its id alone",
      { ...own, venue: { id: "7" }, mapPlaceId: null },
      { venueId: "7" },
    ],
    [
      "a place of the map that may become a venue with its id and as it was shown",
      { ...own, venue: null, mapPlaceId: "map-1" },
      { map: { mapPlaceId: "map-1", place: own } },
    ],
    [
      "a street address or a place used before as the game's own",
      { ...own, venue: null, mapPlaceId: null },
      { own },
    ],
    ["words typed by hand as the game's own", { name: "Mike's garage" }, { own: { name: "Mike's garage" } }],
  ])("saves %s", (_what, place, input) => {
    expect(placeInputOf(place)).toEqual(input);
  });
});
