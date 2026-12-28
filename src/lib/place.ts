import type { AddressInput } from "@/graphql/inputs.generated";

export function formatAddress({ street, city, state, postalCode, country }: AddressInput): string {
  return [street, city, state, postalCode, country].filter(Boolean).join(", ");
}
