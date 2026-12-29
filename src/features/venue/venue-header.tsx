import { Directions } from "@/components/location/directions";
import { buttonVariants } from "@/components/ui/button-variants";
import { TypographyH1, TypographyMuted } from "@/components/ui/typography";
import { SportBadge } from "@/features/game/sport-badge";
import { Link } from "@/i18n/navigation";
import { isKnownSport } from "@/lib/constants";
import { formatAddress } from "@/lib/place";
import { MapPin } from "lucide-react";
import { useTranslations } from "next-intl";
import type { VenuePageQuery } from "./venue-page.generated";

interface VenueHeaderProps {
  venue: NonNullable<VenuePageQuery["venue"]>;
}

export function VenueHeader({ venue }: VenueHeaderProps) {
  const t = useTranslations("venues");
  const sports = venue.sports.filter(isKnownSport);

  return (
    <header className="mb-8 flex flex-col items-start gap-4 sm:flex-row sm:justify-between">
      <div className="flex max-w-full min-w-0 flex-col items-start">
        <TypographyH1 className="text-left text-3xl wrap-anywhere">{venue.name}</TypographyH1>
        <TypographyMuted className="mt-2 max-w-full wrap-anywhere">
          <MapPin className="mr-1 inline size-3.5" aria-hidden="true" />
          {formatAddress(venue.address)}
        </TypographyMuted>
        <Directions coordinates={venue.coordinates} />
        {sports.length > 0 ? (
          <ul aria-label={t("sports")} className="mt-2 flex flex-wrap gap-2">
            {sports.map((sportType) => (
              <li key={sportType}>
                <SportBadge sportType={sportType} size="sm" showLabel />
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      <Link href={`/game?venue=${venue.id}`} className={buttonVariants({ className: "shrink-0" })}>
        {t("createGame")}
      </Link>
    </header>
  );
}
