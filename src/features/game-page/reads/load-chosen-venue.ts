import { ChosenVenueDocument } from "@/features/game-page/form/chosen-venue.generated";
import type { VenueDetailsFragment } from "@/graphql/place.generated";
import { readFor, type ReadResult } from "@/lib/graphql/read-for";

export async function loadChosenVenue(
  id: string | string[] | undefined,
): Promise<ReadResult<VenueDetailsFragment | null>> {
  if (typeof id !== "string" || !id) return { kind: "loaded", data: null };
  return readFor("person", ChosenVenueDocument, { id }, ({ venue }) => venue);
}
