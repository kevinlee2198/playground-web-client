import type { AddressInput, OwnPlaceInput, PlaceInput } from "@/graphql/inputs.generated";

export interface PickedPlace extends OwnPlaceInput {
  venue?: { id: string } | null;
  mapPlaceId?: string | null;
}

export function pickedVenue(venue: OwnPlaceInput & { id: string }): PickedPlace {
  return { ...venue, venue };
}

export function isOwnPlace({ venue, mapPlaceId }: PickedPlace): boolean {
  return !venue && !mapPlaceId;
}

export function formatAddress({ street, city, state, postalCode, country }: AddressInput): string {
  return [street, city, state, postalCode, country].filter(Boolean).join(", ");
}

export function formatPlace({ name, address }: OwnPlaceInput): string {
  return [name, address && formatAddress(address)].filter(Boolean).join(", ");
}

export function placeLines({ name, address }: OwnPlaceInput): { title: string; whereabouts: string } {
  const { street, city, state, country } = address ?? {};
  const title = name || street || city || "";
  const town = [title === city ? null : city, state || country].filter(Boolean).join(", ");
  return {
    title,
    whereabouts: [town, title === street ? null : street].filter(Boolean).join(" · "),
  };
}

export function placeInputOf({
  venue,
  mapPlaceId,
  name,
  address,
  coordinates,
}: PickedPlace): PlaceInput {
  if (venue) return { venueId: venue.id };
  const place = { name, address, coordinates };
  return mapPlaceId ? { map: { mapPlaceId, place } } : { own: place };
}
