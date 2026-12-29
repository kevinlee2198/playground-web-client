"use client";

import { readPlaceSearch } from "@/components/location/reads/read-place-search";
import type { CoordinatesInput } from "@/graphql/inputs.generated";
import type { PickedPlace } from "@/lib/place";
import { useEffect, useEffectEvent, useState } from "react";

const DELAY_MS = 500;
const MIN_LETTERS = 2;

interface PlaceAnswer {
  text: string;
  places: PickedPlace[];
  mapFailed: boolean;
}

export function useLocationSearch(near: CoordinatesInput | null) {
  const [text, setText] = useState("");
  const [answer, setAnswer] = useState<PlaceAnswer | null>(null);

  const read = useEffectEvent((signal: AbortSignal) =>
    readPlaceSearch({ input: { text, near } }, signal),
  );

  useEffect(() => {
    if (!text) return;
    const controller = new AbortController();
    const { signal } = controller;

    const wait = setTimeout(async () => {
      const result = await read(signal);
      if (signal.aborted) return;
      const { places, mapFailed } =
        result.kind === "loaded" ? result.data : { places: [], mapFailed: true };
      setAnswer({
        text,
        places: places.map(({ place, mapPlaceId }) => ({ ...place, mapPlaceId })),
        mapFailed,
      });
    }, DELAY_MS);

    return () => {
      clearTimeout(wait);
      controller.abort();
    };
  }, [text]);

  function search(typed: string) {
    const words = typed.trim();
    const isLongEnough = words.length >= MIN_LETTERS;
    setText(isLongEnough ? words : "");
    if (!isLongEnough) setAnswer(null);
  }

  return { answer, isPending: text !== "" && answer?.text !== text, search };
}
