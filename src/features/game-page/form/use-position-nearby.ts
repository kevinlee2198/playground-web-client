import type { CoordinatesInput } from "@/graphql/inputs.generated";
import { detectBrowserLocation, detectIpLocation } from "@/lib/location-detection";
import { useRef, useState } from "react";

export function usePositionNearby() {
  const [near, setNear] = useState<CoordinatesInput | null>(null);
  const hasLooked = useRef(false);

  async function look() {
    if (hasLooked.current) return;
    hasLooked.current = true;
    const found = (await detectBrowserLocation({ mayAsk: false })) ?? (await detectIpLocation());
    if (found) setNear({ latitude: found.latitude, longitude: found.longitude });
  }

  return { near, look };
}
