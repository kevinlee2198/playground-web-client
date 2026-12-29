"use client";

import { readDiscoverGames } from "@/features/find-games/reads/read-discover-games";
import { type DiscoverSearch, discoverSearchOf } from "@/features/find-games/discover-search";
import { DistancePresets } from "@/features/find-games/distance-presets";
import { GameCardGrid, gameCardId } from "@/features/game/game-card-grid";
import { LocationAutocomplete } from "@/components/location/location-autocomplete";
import { LocationIndicator } from "@/features/find-games/location-indicator";
import { SportFilterPills } from "@/features/find-games/sport-filter-pills";
import { StatusFilterChips } from "@/features/find-games/status-filter-chips";
import { GetStartedLink, InlineCta } from "@/features/find-games/inline-cta";
import { ChoiceLoading, ChosenContent } from "@/components/playground/choice-loading";
import { EndOfList } from "@/components/playground/end-of-list";
import { Button } from "@/components/ui/button";
import { TypographyMuted, TypographyP } from "@/components/ui/typography";
import type { GameListFragment } from "@/features/game/game-list.generated";
import type { CoordinatesInput } from "@/graphql/inputs.generated";
import { useLatestParams } from "@/hooks/use-latest-params";
import { useNextPages } from "@/hooks/use-next-pages";
import type { PickedPlace } from "@/lib/place";
import { useUserLocation } from "@/features/find-games/use-user-location";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

function pointParams({ latitude, longitude }: CoordinatesInput) {
  return { lat: latitude.toFixed(2), lng: longitude.toFixed(2) };
}

interface DiscoverFeedProps extends DiscoverSearch {
  firstPage: GameListFragment;
  showDistancePresets?: boolean;
  showInlineCta?: boolean;
  showFollowing?: boolean;
}

export function DiscoverFeed({
  firstPage,
  initialFilters,
  statusChoice,
  initialSort,
  locationName,
  hasLocation,
  showDistancePresets = false,
  showInlineCta = false,
  showFollowing = false,
}: DiscoverFeedProps) {
  const t = useTranslations();
  const tSports = useTranslations("sports");
  const { latestParams, changeParams } = useLatestParams();
  const chosen = discoverSearchOf(Object.fromEntries(latestParams));

  const { completed: detectionCompleted } = useUserLocation({
    skip: hasLocation,
    onFound: ({ locationName: loc, ...point }) =>
      changeParams({ ...pointParams(point), loc }, "replace"),
  });

  const isMounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const isDetecting = isMounted && !hasLocation && !detectionCompleted;

  const [showLocationSearch, setShowLocationSearch] = useState(false);
  const locationSearchRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (showLocationSearch) {
      const input = locationSearchRef.current?.querySelector("input");
      input?.focus();
    }
  }, [showLocationSearch]);

  const { edges, ...endOfList } = useNextPages(firstPage, (after) =>
    readDiscoverGames({ input: initialFilters, sort: [initialSort], after }),
  );

  function handleLocationSelect({ venue, name, address, coordinates }: PickedPlace) {
    if (coordinates) {
      changeParams({
        ...pointParams(coordinates),
        loc: (venue ? name : address?.city) ?? null,
      });
    }
    setShowLocationSearch(false);
  }

  function handleLocationClear() {
    changeParams({ lat: null, lng: null, loc: null, radius: null });
    setShowLocationSearch(false);
  }

  const here = initialFilters.nearLocation;
  const activeSportType = initialFilters.sportType ?? null;

  function buildEmptyMessage(): string {
    const sportName = activeSportType ? tSports(activeSportType) : null;
    const statusLabel = statusChoice ? t(`game.status.${statusChoice}`) : null;
    const namedLocation = hasLocation ? locationName : null;

    if (sportName && statusLabel && namedLocation) {
      return t("game.discover.noGamesNearWithSportAndStatus", {
        sport: sportName,
        status: statusLabel,
        location: namedLocation,
      });
    }
    if (sportName && statusLabel && hasLocation) {
      return t("game.discover.noGamesNearYouWithSportAndStatus", {
        sport: sportName,
        status: statusLabel,
      });
    }
    if (sportName && namedLocation) {
      return t("game.discover.noGamesNearWithSport", {
        sport: sportName,
        location: namedLocation,
      });
    }
    if (sportName && hasLocation) {
      return t("game.discover.noGamesNearYouWithSport", { sport: sportName });
    }
    if (statusLabel && namedLocation) {
      return t("game.discover.noGamesNearWithStatus", {
        status: statusLabel,
        location: namedLocation,
      });
    }
    if (statusLabel && hasLocation) {
      return t("game.discover.noGamesNearYouWithStatus", { status: statusLabel });
    }
    if (sportName) {
      return t("game.discover.noGamesEverywhereWithSport", { sport: sportName });
    }
    if (statusLabel) {
      return t("game.discover.noGamesWithStatus", { status: statusLabel });
    }
    if (namedLocation) {
      return t("game.discover.noGamesNear", { location: namedLocation });
    }
    if (hasLocation) {
      return t("game.discover.noGamesNearYou");
    }
    return t("game.discover.noGamesEverywhere");
  }

  function buildEmptyDescription(): string {
    if (hasLocation) {
      return t("game.discover.noGamesNearDescription");
    }
    return t("game.discover.noGamesEverywhereDescription");
  }

  return (
    <div className="space-y-4">
      <div
        className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
        aria-live="polite"
      >
        <LocationIndicator
          locationName={locationName}
          hasLocation={hasLocation}
          isDetecting={isDetecting}
          onChangeClick={() => setShowLocationSearch((prev) => !prev)}
        />
        {showDistancePresets && hasLocation && (
          <DistancePresets
            selected={chosen.distanceMiles}
            onSelect={(miles) => {
              if (miles !== chosen.distanceMiles) changeParams({ radius: String(miles) });
            }}
          />
        )}
      </div>

      {showLocationSearch && (
        <div ref={locationSearchRef} className="rounded-lg border bg-card p-4 space-y-2">
          <LocationAutocomplete
            near={here ? { latitude: here.latitude, longitude: here.longitude } : null}
            value={null}
            onSelect={handleLocationSelect}
            onClear={handleLocationClear}
          />
          {hasLocation && (
            <Button
              variant="ghost"
              size="sm"
              onClick={handleLocationClear}
            >
              {t("game.discover.showAllGames")}
            </Button>
          )}
        </div>
      )}

      <div className="flex flex-col gap-3">
        <SportFilterPills
          selected={chosen.initialFilters.sportType ?? null}
          onSelect={(sportType) => changeParams({ sportType })}
        />
        <div className="flex items-center gap-2">
          <StatusFilterChips
            selected={chosen.statusChoice}
            onSelect={(gameStatus) => changeParams({ gameStatus })}
          />
          <ChoiceLoading />
        </div>
      </div>

      {showInlineCta && <GetStartedLink />}

      <ChosenContent className="space-y-4">
        {edges.length === 0 ? (
          <div className="py-12 text-center">
            <TypographyP className="text-lg font-semibold text-muted-foreground">
              {buildEmptyMessage()}
            </TypographyP>
            <TypographyMuted className="mt-2">
              {buildEmptyDescription()}
            </TypographyMuted>
          </div>
        ) : (
          <>
            <GameCardGrid
              edges={showInlineCta ? edges.slice(0, 4) : edges}
              showFollowing={showFollowing}
            />
            {showInlineCta && edges.length >= 4 && <InlineCta />}
            {showInlineCta && edges.length > 4 && (
              <GameCardGrid edges={edges.slice(4)} showFollowing={showFollowing} />
            )}

            <EndOfList
              {...endOfList}
              headingId={gameCardId(edges[edges.length - 1].node.id)}
              closingText={t("game.noGamesDescription")}
            />
          </>
        )}
      </ChosenContent>
    </div>
  );
}
