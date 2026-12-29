import { Directions } from "@/components/location/directions";
import { TypographyMuted } from "@/components/ui/typography";
import { Link } from "@/i18n/navigation";
import { formatAddress } from "@/lib/place";
import { MapPin } from "lucide-react";
import type { GamePlaceFragment } from "./game-place.generated";

export function GamePlace({ game: { place, court } }: { game: GamePlaceFragment }) {
  if (!place) return null;

  const { name, address, coordinates, venue } = place;
  const hasSpot = Boolean(name || court);

  return (
    <div className="flex max-w-full flex-col items-center text-center">
      <TypographyMuted className="max-w-full wrap-anywhere">
        <MapPin className="mr-1 inline size-3.5" aria-hidden="true" />
        {hasSpot ? (
          <span className="font-medium text-foreground">
            {venue ? (
              <Link
                href={`/venue/${venue.id}`}
                className="rounded-sm underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {name}
              </Link>
            ) : (
              name
            )}
            {name && court ? " · " : null}
            {court}
          </span>
        ) : null}
        {address ? (
          <span className={hasSpot ? "block" : undefined}>{formatAddress(address)}</span>
        ) : null}
      </TypographyMuted>
      {coordinates ? (
        <Directions coordinates={coordinates} creditClassName="justify-center" />
      ) : null}
    </div>
  );
}
