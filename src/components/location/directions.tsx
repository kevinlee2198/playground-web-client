"use client";

import type { CoordinatesInput } from "@/graphql/inputs.generated";
import { useTranslations } from "next-intl";
import { MapCredit } from "./map-credit";

function directionsUrl({ latitude, longitude }: CoordinatesInput): string {
  const params = new URLSearchParams({ api: "1", destination: `${latitude},${longitude}` });
  return `https://www.google.com/maps/dir/?${params}`;
}

interface DirectionsProps {
  coordinates: CoordinatesInput;
  creditClassName?: string;
}

export function Directions({ coordinates, creditClassName }: DirectionsProps) {
  const t = useTranslations();

  return (
    <>
      <a
        href={directionsUrl(coordinates)}
        target="_blank"
        rel="noopener noreferrer"
        className="rounded py-2 text-sm font-medium underline underline-offset-2 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {t("location.directions")}
      </a>
      <MapCredit className={creditClassName} />
    </>
  );
}
