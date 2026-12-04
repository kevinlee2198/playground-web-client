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

export interface Location {
  id: string;
  name: string | null;
  address: {
    street: string | null;
    city: string;
    state: string | null;
    postalCode: string | null;
    country: string;
  };
  coordinates: {
    latitude: number;
    longitude: number;
  } | null;
}
