export interface LocationValue {
  address: {
    street?: string;
    city: string;
    state?: string;
    postalCode?: string;
    country: string;
  };
  coordinates?: {
    latitude: number;
    longitude: number;
  };
  displayName: string;
}
