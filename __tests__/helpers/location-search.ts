import type { useLocationSearch as realUseLocationSearch } from "@/components/location/use-location-search";

type LocationSearch = ReturnType<typeof realUseLocationSearch>;

export const bostonCommon = {
  name: "Boston Common",
  address: { street: "139 Tremont St", city: "Boston", country: "USA" },
  coordinates: { latitude: 42.36, longitude: -71.06 },
};

export const BOSTON_COMMON = "Boston Common, 139 Tremont St, Boston, USA";

const found: LocationSearch = {
  suggestions: [{ id: "common", displayName: BOSTON_COMMON, ...bostonCommon }],
  isLoading: false,
  error: null,
  hasSearched: true,
  search: () => {},
  clearSuggestions: () => {},
};

let current = found;

export function searchAnswers(changes: Partial<LocationSearch> = {}) {
  current = { ...found, ...changes };
}

export const useLocationSearch = () => current;
