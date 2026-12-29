"use client";

import type { IpGeocodeResponse } from "@/app/api/geocode/ip/route";
import { isValidCoordinates } from "@/lib/location-detection";
import { useEffect, useEffectEvent, useRef, useState } from "react";

interface FoundLocation {
  latitude: number;
  longitude: number;
  locationName: string | null;
}

interface UseUserLocationOptions {
  skip: boolean;
  onFound: (location: FoundLocation) => void;
}

interface UseUserLocationResult {
  completed: boolean;
}

/**
 * Detects user location via Browser Geolocation → IP fallback.
 * When a location is detected, calls `onFound` with it.
 *
 * Returns `{ completed }` so the caller can distinguish "still detecting"
 * from "detection finished, no location found".
 *
 * Does NOT run if:
 * - `skip` is true (URL already has location)
 * - Detection has already finished in this component instance
 */
export function useUserLocation({
  skip,
  onFound,
}: UseUserLocationOptions): UseUserLocationResult {
  const detectionFinished = useRef(skip);
  const [completed, setCompleted] = useState(skip);
  const reportFound = useEffectEvent(onFound);

  useEffect(() => {
    if (skip || detectionFinished.current) return;

    let cancelled = false;

    async function detect() {
      const browserLoc = await detectBrowserLocation();
      if (!cancelled && browserLoc) {
        reportFound({ ...browserLoc, locationName: null });
        finish();
        return;
      }

      const ipLoc = await detectIpLocation();
      if (!cancelled && ipLoc) {
        reportFound(ipLoc);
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

    detect();

    return () => {
      cancelled = true;
    };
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
