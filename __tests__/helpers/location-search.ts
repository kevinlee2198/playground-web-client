import type { useLocationSearch as realUseLocationSearch } from "@/components/location/use-location-search";
import type { PickedPlace } from "@/lib/place";
import { vi } from "vitest";

type LocationSearch = ReturnType<typeof realUseLocationSearch>;

export const bostonCommon = {
  name: "Boston Common",
  address: { street: "139 Tremont St", city: "Boston", state: "MA", country: "USA" },
  coordinates: { latitude: 42.36, longitude: -71.06 },
};

export const BOSTON_COMMON = "Boston Common, 139 Tremont St, Boston, MA, USA";
export const BOSTON_COMMON_LINE = "Boston Common Boston, MA · 139 Tremont St";

export function found(places: PickedPlace[], mapFailed = false): LocationSearch["answer"] {
  return { text: "found", places, mapFailed };
}

const boston: LocationSearch = {
  answer: found([bostonCommon]),
  isPending: false,
  search: () => {},
};

let current = boston;

export function searchAnswers(changes: Partial<LocationSearch> = {}) {
  current = { ...boston, ...changes };
}

export const searchedNear = vi.fn();

export const useLocationSearch: typeof realUseLocationSearch = (near) => {
  searchedNear(near);
  return current;
};
