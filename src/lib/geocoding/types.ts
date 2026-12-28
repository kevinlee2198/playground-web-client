export interface GeocodeSuggestion {
  id: string;
  name?: string;
  displayName: string;
  address: {
    street?: string;
    city: string;
    state?: string;
    postalCode?: string;
    country: string;
  };
  coordinates: {
    latitude: number;
    longitude: number;
  };
}

export interface GeocodeSearchResponse {
  suggestions: GeocodeSuggestion[];
}
