import type { VenueDetailsFragment } from "@/graphql/place.generated";

export function mockVenue(overrides: Partial<VenueDetailsFragment> = {}): VenueDetailsFragment {
  return {
    id: "9",
    name: "Riverside Park",
    address: {
      street: "1 River Road",
      city: "Springfield",
      state: "IL",
      postalCode: "62701",
      country: "US",
    },
    coordinates: { latitude: 39.8, longitude: -89.65 },
    ...overrides,
  };
}
