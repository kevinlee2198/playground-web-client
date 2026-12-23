"use client";

import { DistancePresets } from "@/components/game/distance-presets";
import { GameCardGrid, gameCardId } from "@/components/game/game-card-grid";
import { LocationAutocomplete } from "@/components/location/location-autocomplete";
import { LocationIndicator } from "@/components/game/location-indicator";
import { SportFilterPills } from "@/components/game/sport-filter-pills";
import { StatusFilterChips } from "@/components/game/status-filter-chips";
import { GetStartedLink, InlineCta } from "@/components/home/inline-cta";
import { LoadError } from "@/components/playground/load-error";
import { Button } from "@/components/ui/button";
import { LoadingStatus } from "@/components/ui/loading-status";
import { TypographyMuted, TypographyP } from "@/components/ui/typography";
import type { GameStatus, SportType } from "@/graphql/enums.generated";
import type { GameListFragment } from "@/graphql/game-list.generated";
import type { GameFilterInput } from "@/graphql/inputs.generated";
import { useGamePages } from "@/hooks/use-game-pages";
import { useUserLocation } from "@/hooks/use-user-location";
import { usePathname, useRouter } from "@/i18n/navigation";
import type { LocationValue } from "@/lib/types/location";
import type { GameSortParams } from "@/lib/types/game";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

interface DiscoverFeedProps {
  initialEdges: GameListFragment["edges"];
  initialPageInfo: GameListFragment["pageInfo"];
  initialFilters: GameFilterInput;
  initialSort: GameSortParams;
  locationName: string | null;
  hasLocation: boolean;
  distanceMiles: number;
  showDistancePresets?: boolean;
  showInlineCta?: boolean;
  showFollowing?: boolean;
}

export function DiscoverFeed({
  initialEdges,
  initialPageInfo,
  initialFilters,
  initialSort,
  locationName,
  hasLocation,
  distanceMiles,
  showDistancePresets = false,
  showInlineCta = false,
  showFollowing = false,
}: DiscoverFeedProps) {
  const t = useTranslations();
  const tSports = useTranslations("sports");
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const { completed: detectionCompleted } = useUserLocation({ skip: hasLocation });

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

  const { edges, hasNextPage, isPending, hasError, loadNextPage, endOfListRef } =
    useGamePages({
      initialEdges,
      initialPageInfo,
      filters: initialFilters,
      sort: initialSort,
    });

  function updateLocationInUrl(lat: number, lng: number, loc: string) {
    const params = new URLSearchParams(searchParams.toString());
    params.set("lat", lat.toFixed(4));
    params.set("lng", lng.toFixed(4));
    params.set("loc", loc);
    router.push(`${pathname}?${params.toString()}`);
  }

  function clearLocationInUrl() {
    const params = new URLSearchParams(searchParams.toString());
    params.delete("lat");
    params.delete("lng");
    params.delete("loc");
    params.delete("radius");
    router.push(`${pathname}?${params.toString()}`);
  }

  function updateRadiusInUrl(miles: number) {
    const params = new URLSearchParams(searchParams.toString());
    params.set("radius", String(miles));
    router.push(`${pathname}?${params.toString()}`);
  }

  function updateSportTypeInUrl(sportType: SportType | null) {
    const params = new URLSearchParams(searchParams.toString());
    if (sportType) {
      params.set("sportType", sportType);
    } else {
      params.delete("sportType");
    }
    router.push(`${pathname}?${params.toString()}`);
  }

  function updateGameStatusInUrl(gameStatus: GameStatus | null) {
    const params = new URLSearchParams(searchParams.toString());
    if (gameStatus) {
      params.set("gameStatus", gameStatus);
    } else {
      params.delete("gameStatus");
    }
    router.push(`${pathname}?${params.toString()}`);
  }

  function handleLocationSelect(loc: LocationValue) {
    if (loc.coordinates) {
      updateLocationInUrl(
        loc.coordinates.latitude,
        loc.coordinates.longitude,
        loc.displayName,
      );
    }
    setShowLocationSearch(false);
  }

  function handleLocationClear() {
    clearLocationInUrl();
    setShowLocationSearch(false);
  }

  const activeSportType = initialFilters.sportType ?? null;
  const activeGameStatus = initialFilters.gameStatus ?? null;

  function buildEmptyMessage(): string {
    const sportName = activeSportType ? tSports(activeSportType) : null;
    const statusLabel = activeGameStatus
      ? t(`game.status.${activeGameStatus}`)
      : null;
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
            selected={distanceMiles}
            onSelect={updateRadiusInUrl}
          />
        )}
      </div>

      {showLocationSearch && (
        <div ref={locationSearchRef} className="rounded-lg border bg-card p-4 space-y-2">
          <LocationAutocomplete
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
          selected={activeSportType}
          onSelect={updateSportTypeInUrl}
          disabled={isDetecting}
        />
        <StatusFilterChips
          selected={activeGameStatus}
          onSelect={updateGameStatusInUrl}
          disabled={isDetecting}
        />
      </div>

      {showInlineCta && <GetStartedLink />}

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

          <div
            ref={endOfListRef}
            className="mt-8 flex min-h-10 flex-col items-center justify-center"
          >
            <LoadingStatus
              loading={isPending}
              label={t("common.pending.loading")}
              size="lg"
            />
            {hasError && (
              <LoadError
                headingId={gameCardId(edges[edges.length - 1].node.id)}
                onRetry={loadNextPage}
              />
            )}
            {!hasNextPage && edges.length > 0 && (
              <TypographyMuted>
                {t("game.noGamesDescription")}
              </TypographyMuted>
            )}
          </div>
        </>
      )}
    </div>
  );
}
