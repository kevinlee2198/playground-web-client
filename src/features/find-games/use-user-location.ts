"use client";

import { detectBrowserLocation, detectIpLocation } from "@/lib/location-detection";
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
      const browserLoc = await detectBrowserLocation({ mayAsk: true });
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
