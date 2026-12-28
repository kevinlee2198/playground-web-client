"use client";

import { MapCredit } from "@/components/location/map-credit";
import { TypographyMuted } from "@/components/ui/typography";
import { formatAddress } from "@/lib/place";
import { MapPin } from "lucide-react";
import { useTranslations } from "next-intl";
import type { GamePlaceFragment } from "./game-place.generated";

type Coordinates = NonNullable<NonNullable<GamePlaceFragment["place"]>["coordinates"]>;

function directionsUrl({ latitude, longitude }: Coordinates): string {
  const params = new URLSearchParams({ api: "1", destination: `${latitude},${longitude}` });
  return `https://www.google.com/maps/dir/?${params}`;
}

export function GamePlace({ game: { place, court } }: { game: GamePlaceFragment }) {
  const t = useTranslations();
  if (!place) return null;

  const { name, address, coordinates } = place;
  const spot = [name, court].filter(Boolean).join(" · ");

  return (
    <div className="flex max-w-full flex-col items-center text-center">
      <TypographyMuted className="max-w-full wrap-anywhere">
        <MapPin className="mr-1 inline size-3.5" aria-hidden="true" />
        {spot ? <span className="font-medium text-foreground">{spot}</span> : null}
        {address ? <span className={spot ? "block" : undefined}>{formatAddress(address)}</span> : null}
      </TypographyMuted>
      {coordinates ? (
        <>
          <a
            href={directionsUrl(coordinates)}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded py-2 text-sm font-medium underline underline-offset-2 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {t("game.directions")}
          </a>
          <MapCredit className="justify-center" />
        </>
      ) : null}
    </div>
  );
}
