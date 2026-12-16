"use client";

import type { IpGeocodeResponse } from "@/app/api/geocode/ip/route";
import { isValidCoordinates } from "@/lib/location-detection";
import { usePathname, useRouter } from "@/i18n/navigation";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

interface UseUserLocationOptions {
  skip?: boolean;
}

interface UseUserLocationResult {
  completed: boolean;
}

/**
 * Detects user location via Browser Geolocation → IP fallback.
 * When a location is detected, updates URL search params (lat, lng, loc)
 * which triggers a Server Component re-render.
 *
 * Returns `{ completed }` so the caller can distinguish "still detecting"
 * from "detection finished, no location found".
 *
 * Does NOT run if:
 * - `skip` is true (URL already has location)
 * - Detection has already finished in this component instance
 */
export function useUserLocation({
  skip = false,
}: UseUserLocationOptions = {}): UseUserLocationResult {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const detectionFinished = useRef(false);
  const [completed, setCompleted] = useState(skip);

  useEffect(() => {
    if (skip || detectionFinished.current) return;

    let cancelled = false;

    async function detect() {
      const browserLoc = await detectBrowserLocation();
      if (!cancelled && browserLoc) {
        updateUrlWithLocation(browserLoc.latitude, browserLoc.longitude, null);
        finish();
        return;
      }

      const ipLoc = await detectIpLocation();
      if (!cancelled && ipLoc) {
        updateUrlWithLocation(ipLoc.latitude, ipLoc.longitude, ipLoc.locationName);
        finish();
        return;
      }

      if (!cancelled) {
        finish();
      }
    }

    function finish() {
      detectionFinished.current = true;
      setCompleted(true);
    }

    function updateUrlWithLocation(lat: number, lng: number, loc: string | null) {
      const params = new URLSearchParams(searchParams.toString());
      params.set("lat", lat.toFixed(4));
      params.set("lng", lng.toFixed(4));
      if (loc) {
        params.set("loc", loc);
      }
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    }

    detect();

    return () => {
      cancelled = true;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [skip]);

  return { completed };
}

async function detectBrowserLocation(): Promise<{ latitude: number; longitude: number } | null> {
  if (typeof navigator === "undefined" || !navigator.geolocation) return null;

  try {
    const permission = await navigator.permissions.query({ name: "geolocation" });
    if (permission.state === "denied") return null;
  } catch {}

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

async function detectIpLocation(): Promise<IpGeocodeResponse | null> {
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
