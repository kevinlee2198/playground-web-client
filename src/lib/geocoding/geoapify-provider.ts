import { ADDRESS_MAX_LENGTHS, PLACE_NAME_MAX_LENGTH } from "@/lib/constants";
import type { GeocodingProvider } from "./geocode-provider";
import type { GeocodeSuggestion } from "./types";

interface GeoapifyResult {
  place_id: string;
  formatted: string;
  name?: string;
  housenumber?: string;
  street?: string;
  city?: string;
  state?: string;
  postcode?: string;
  country?: string;
  lat: number;
  lon: number;
}

const AUTOCOMPLETE_URL = "https://api.geoapify.com/v1/geocode/autocomplete";
const TIME_LIMIT_MS = 10_000;

function ifWithin(limit: number, text: string | undefined): string | undefined {
  return text && text.length <= limit ? text : undefined;
}

function toSuggestion(result: GeoapifyResult): GeocodeSuggestion | null {
  const { name, housenumber, street, state, postcode } = result;
  const city = ifWithin(ADDRESS_MAX_LENGTHS.city, result.city);
  const country = ifWithin(ADDRESS_MAX_LENGTHS.country, result.country);

  if (!city || !country) {
    return null;
  }

  return {
    id: result.place_id,
    name: name === street || name === city ? undefined : ifWithin(PLACE_NAME_MAX_LENGTH, name),
    displayName: result.formatted,
    address: {
      street: ifWithin(
        ADDRESS_MAX_LENGTHS.street,
        housenumber && street ? `${housenumber} ${street}` : street,
      ),
      city,
      state: ifWithin(ADDRESS_MAX_LENGTHS.state, state),
      postalCode: ifWithin(ADDRESS_MAX_LENGTHS.postalCode, postcode),
      country,
    },
    coordinates: { latitude: result.lat, longitude: result.lon },
  };
}

export class GeoapifyProvider implements GeocodingProvider {
  async search(query: string, limit: number): Promise<GeocodeSuggestion[]> {
    const apiKey = process.env.GEOAPIFY_API_KEY;
    if (!apiKey) {
      throw new Error("GEOAPIFY_API_KEY is not set");
    }

    const params = new URLSearchParams({
      text: query,
      limit: String(limit),
      lang: "en",
      // Without this, Geoapify prefers the country of the caller, which is our server.
      bias: "countrycode:none",
      format: "json",
      apiKey,
    });

    const response = await fetch(`${AUTOCOMPLETE_URL}?${params}`, {
      signal: AbortSignal.timeout(TIME_LIMIT_MS),
    });

    if (!response.ok) {
      throw new Error(`Geoapify answered with status ${response.status}`);
    }

    const { results }: { results: GeoapifyResult[] } = await response
      .json()
      .catch(() => {
        throw new Error("Geoapify's answer could not be read");
      });

    return results
      .map(toSuggestion)
      .filter((suggestion) => suggestion !== null);
  }
}
