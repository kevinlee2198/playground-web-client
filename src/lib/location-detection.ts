import type { IpGeocodeResponse } from "@/app/api/geocode/ip/route";

export interface ParsedLocation {
  latitude: number;
  longitude: number;
  locationName: string | null;
}

export const DISTANCE_PRESETS_MILES = [5, 10, 25, 50] as const;

export const DEFAULT_DISTANCE_MILES = 25;

const METERS_PER_MILE = 1609.344;

export function isValidCoordinates(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

async function geolocationPermission() {
  try {
    return (await navigator.permissions.query({ name: "geolocation" })).state;
  } catch {
    return "prompt";
  }
}

export async function detectBrowserLocation({
  mayAsk,
}: {
  mayAsk: boolean;
}): Promise<{ latitude: number; longitude: number } | null> {
  if (!navigator.geolocation) return null;
  const permission = await geolocationPermission();
  if (permission === "denied" || (permission === "prompt" && !mayAsk)) return null;

  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude } = position.coords;
        if (isValidCoordinates(latitude, longitude)) {
          resolve({ latitude, longitude });
        } else {
          resolve(null);
        }
      },
      () => resolve(null),
      { timeout: 8000, maximumAge: 300000 },
    );
  });
}

export async function detectIpLocation(): Promise<IpGeocodeResponse | null> {
  try {
    const response = await fetch("/api/geocode/ip");
    if (!response.ok) return null;
    const data: IpGeocodeResponse = await response.json();
    if (!isValidCoordinates(data.latitude, data.longitude)) return null;
    return data;
  } catch {
    return null;
  }
}

export function parseLocationParams(
  params: Record<string, string | string[] | undefined>,
): ParsedLocation | null {
  const latStr = typeof params.lat === "string" ? params.lat : null;
  const lngStr = typeof params.lng === "string" ? params.lng : null;

  if (!latStr || !lngStr) return null;

  const lat = Number(latStr);
  const lng = Number(lngStr);

  if (!isValidCoordinates(lat, lng)) return null;

  const loc = typeof params.loc === "string" ? params.loc : null;

  return { latitude: lat, longitude: lng, locationName: loc };
}

export function parseRadiusParam(
  value: string | string[] | undefined,
): number {
  if (typeof value !== "string") return DEFAULT_DISTANCE_MILES;
  const num = Number(value);
  if (
    DISTANCE_PRESETS_MILES.includes(
      num as (typeof DISTANCE_PRESETS_MILES)[number],
    )
  ) {
    return num;
  }
  return DEFAULT_DISTANCE_MILES;
}

export function milesToMeters(miles: number): number {
  return miles * METERS_PER_MILE;
}

export function metersToMiles(meters: number): number {
  return meters / METERS_PER_MILE;
}

export function formatDistance(meters: number): string {
  const miles = metersToMiles(meters);
  if (miles < 0.1) return "< 0.1 mi";
  return `${miles.toFixed(1)} mi`;
}
