import type { AddressInput, OwnPlaceInput } from "@/graphql/inputs.generated";

export function formatAddress({ street, city, state, postalCode, country }: AddressInput): string {
  return [street, city, state, postalCode, country].filter(Boolean).join(", ");
}

export function formatPlace({ name, address }: OwnPlaceInput): string {
  return [name, address && formatAddress(address)].filter(Boolean).join(", ");
}
