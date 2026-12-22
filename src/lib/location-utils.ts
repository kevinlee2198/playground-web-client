import type { LocationFieldsFragment } from "@/graphql/location.generated";
import type { LocationValue } from "@/lib/types/location";

export function formatAddress(address: {
  street?: string | null;
  city?: string | null;
  state?: string | null;
  postalCode?: string | null;
  country: string;
}): string {
  return [
    address.street,
    address.city,
    address.state,
    address.postalCode,
    address.country,
  ]
    .filter(Boolean)
    .join(", ");
}

export function formatLocationShort(location: LocationFieldsFragment): string {
  const { city, state, country } = location.address;
  if (city) {
    return state ? `${city}, ${state}` : city;
  }
  if (state) {
    return `${state}, ${country}`;
  }
  return country;
}

export function locationToValue(location: LocationFieldsFragment): LocationValue {
  return {
    address: {
      street: location.address.street ?? undefined,
      city: location.address.city,
      state: location.address.state ?? undefined,
      postalCode: location.address.postalCode ?? undefined,
      country: location.address.country,
    },
    coordinates: location.coordinates ?? undefined,
    displayName: formatAddress(location.address),
  };
}
