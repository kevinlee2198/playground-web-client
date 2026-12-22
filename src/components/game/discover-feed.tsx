"use client";

import { loadMoreGames } from "@/app/[locale]/game/actions";
import { DistancePresets } from "@/components/game/distance-presets";
import { GameCard } from "@/components/game/game-card";
import { LocationAutocomplete } from "@/components/location/location-autocomplete";
import { LocationIndicator } from "@/components/game/location-indicator";
import { SportFilterPills } from "@/components/game/sport-filter-pills";
import { StatusFilterChips } from "@/components/game/status-filter-chips";
import { GetStartedLink, InlineCta } from "@/components/home/inline-cta";
import { Button } from "@/components/ui/button";
import { LoadingStatus } from "@/components/ui/loading-status";
import { TypographyMuted, TypographyP } from "@/components/ui/typography";
import { useUserLocation } from "@/hooks/use-user-location";
import { usePathname, useRouter } from "@/i18n/navigation";
import type { PageInfo } from "@/lib/graphql-connection";
import type { LocationValue } from "@/lib/types/location";
import type {
  GameEdgeWithDistance,
  GameFilterParams,
  GameSortParams,
} from "@/lib/types/game";
import { GameStatus, SportType } from "@/lib/constants";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  useTransition,
} from "react";

const GAME_STATUS_LABEL_KEY = {
  [GameStatus.SCHEDULED]: "upcoming",
  [GameStatus.IN_PROGRESS]: "live",
  [GameStatus.COMPLETE]: "completed",
  [GameStatus.FINALIZED]: "completed",
  [GameStatus.CANCELLED]: "cancelled",
  [GameStatus.FORFEITED]: "forfeited",
} as const satisfies Record<GameStatus, string>;

interface DiscoverFeedProps {
  initialEdges: GameEdgeWithDistance[];
  initialPageInfo: PageInfo;
  initialFilters: GameFilterParams;
  initialSort: GameSortParams;
  locationName: string | null;
  hasLocation: boolean;
  distanceMiles: number;
  showDistancePresets?: boolean;
  showInlineCta?: boolean;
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

  const [edges, setEdges] = useState(initialEdges);
  const [pageInfo, setPageInfo] = useState(initialPageInfo);
  const [isPending, startTransition] = useTransition();
  const observerRef = useRef<IntersectionObserver | null>(null);
  const loadMoreRef = useRef<HTMLDivElement>(null);

  const [prevInitialEdges, setPrevInitialEdges] = useState(initialEdges);
  if (prevInitialEdges !== initialEdges) {
    setPrevInitialEdges(initialEdges);
    setEdges(initialEdges);
    setPageInfo(initialPageInfo);
  }

  const loadMore = useCallback(() => {
    if (!pageInfo.hasNextPage || isPending || !pageInfo.endCursor) return;

    startTransition(async () => {
      const result = await loadMoreGames(
        initialFilters,
        initialSort,
        pageInfo.endCursor!,
      );
      if (result?.edges && result?.pageInfo) {
        setEdges((prev) => [...prev, ...result.edges]);
        setPageInfo(result.pageInfo);
      }
    });
  }, [pageInfo, isPending, initialFilters, initialSort]);

  useEffect(() => {
    observerRef.current = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          loadMore();
        }
      },
      { rootMargin: "100px" },
    );

    if (loadMoreRef.current) {
      observerRef.current.observe(loadMoreRef.current);
    }

    return () => observerRef.current?.disconnect();
  }, [loadMore]);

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
      ? t(`game.discover.${GAME_STATUS_LABEL_KEY[activeGameStatus]}`)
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
          <div className="grid gap-6 sm:grid-cols-2">
            {edges.slice(0, showInlineCta ? 4 : edges.length).map((edge) => (
              <GameCard
                key={edge.node.id}
                game={edge.node}
                distance={edge.distance}
              />
            ))}
          </div>
          {showInlineCta && edges.length >= 4 && <InlineCta />}
          {showInlineCta && edges.length > 4 && (
            <div className="grid gap-6 sm:grid-cols-2">
              {edges.slice(4).map((edge) => (
                <GameCard
                  key={edge.node.id}
                  game={edge.node}
                  distance={edge.distance}
                />
              ))}
            </div>
          )}

          <div
            ref={loadMoreRef}
            className="mt-8 flex h-10 items-center justify-center"
          >
            <LoadingStatus
              loading={isPending}
              label={t("game.loadingMore")}
              size="lg"
            />
            {!pageInfo.hasNextPage && edges.length > 0 && (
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
