"use client";

import { CollapsibleStats } from "@/features/stats/collapsible-stats";
import { accountIds } from "@/features/game/account-ids";
import { enteredNameOf, sideName } from "@/features/game/score/side-name";
import { hasRecordedValue, type StatsViewer } from "@/features/stats/stats-grid/rows";
import { NoStats, StatsGrid } from "@/features/stats/stats-grid/stats-grid";
import {
  useFailedCategories,
  useRecordedCategories,
} from "@/features/stats/stats-grid/use-stats-store";
import { PageLoadError } from "@/components/playground/page-load-error";
import { TypographyH2, TypographyH3, TypographyMuted } from "@/components/ui/typography";
import { GameStatus, ParticipationType } from "@/graphql/enums.generated";
import { isKnownSport } from "@/lib/constants";
import {
  SPORT_CATEGORIES,
  STAT_CATEGORIES,
  type StatCategoryKey,
  type StatsRows,
} from "@/features/stats/categories";
import { initialSort, toggleSort } from "@/features/stats/sort";
import type { Translator } from "@/i18n/translator";
import type { UserRef } from "@/lib/types/game";
import { useTranslations } from "next-intl";
import { useId, useMemo, useState } from "react";
import type { GameDetailFragment, GameSideFragment } from "@/features/game/game-detail.generated";

interface StatsGroup {
  id: string;
  name: string;
  isEnteredName: boolean;
  memberCount: number;
  players: UserRef[];
  onlyGuests: boolean;
}

type Athletes = GameSideFragment["athletes"];

function playersOf(athletes: Athletes): UserRef[] {
  return athletes.flatMap(({ person }) => person.user ?? []);
}

function areOnlyGuests(athletes: Athletes): boolean {
  return (
    athletes.length > 0 &&
    athletes.every(({ person }) => person.name !== null && person.user === null)
  );
}

function statsGroups(
  { sides, participationType }: Pick<GameDetailFragment, "sides" | "participationType">,
  t: Translator,
): StatsGroup[] {
  if (participationType === ParticipationType.TEAM) {
    return sides.map((team) => ({
      id: team.id,
      name: sideName(team, participationType, t),
      isEnteredName: enteredNameOf(team) !== null,
      memberCount: team.athletes.length,
      players: playersOf(team.athletes),
      onlyGuests: areOnlyGuests(team.athletes),
    }));
  }

  const athletes = sides.flatMap((side) => side.athletes);
  const players = playersOf(athletes);
  return players.length > 0
    ? [
        {
          id: "sides",
          name: t("stats.players"),
          isEnteredName: false,
          memberCount: athletes.length,
          players,
          onlyGuests: false,
        },
      ]
    : [];
}

function useOpenGroups({ canEnterStats, gameStatus }: GameDetailFragment) {
  const [choices, setChoices] = useState<Readonly<Record<string, boolean>>>({});
  const [openByDefault, setOpenByDefault] = useState(
    canEnterStats && gameStatus !== GameStatus.FINALIZED,
  );
  const [couldEnterStats, setCouldEnterStats] = useState(canEnterStats);

  if (couldEnterStats !== canEnterStats) {
    setCouldEnterStats(canEnterStats);
    if (canEnterStats) setOpenByDefault(true);
  }

  return {
    isOpen: (key: string) => choices[key] ?? openByDefault,
    choose: (key: string, open: boolean) =>
      setChoices((previous) => ({ ...previous, [key]: open })),
  };
}

interface TeamGridProps<K extends StatCategoryKey> {
  category: K;
  group: StatsGroup;
  viewer: StatsViewer;
  sectionHeadingId: string | null;
  openGroups: ReturnType<typeof useOpenGroups>;
}

function TeamGrid<K extends StatCategoryKey>({
  category,
  group,
  viewer,
  sectionHeadingId,
  openGroups,
}: TeamGridProps<K>) {
  const teamNameId = useId();
  const key = `${category}:${group.id}`;
  const { definition } = STAT_CATEGORIES[category];
  const [sort, setSort] = useState(() => initialSort(definition));

  return (
    <CollapsibleStats
      headingLevel={sectionHeadingId === null ? 3 : 4}
      teamName={group.name}
      isEnteredName={group.isEnteredName}
      teamNameId={teamNameId}
      memberCount={group.memberCount}
      open={openGroups.isOpen(key)}
      onOpenChange={(open) => openGroups.choose(key, open)}
    >
      <StatsGrid
        category={category}
        labelledBy={sectionHeadingId === null ? teamNameId : `${sectionHeadingId} ${teamNameId}`}
        players={group.players}
        onlyGuests={group.onlyGuests}
        viewer={viewer}
        sort={sort}
        onSort={(statKey) => setSort((previous) => toggleSort(previous, statKey))}
      />
    </CollapsibleStats>
  );
}

function hasStatsOf<K extends StatCategoryKey>(
  category: K,
  rows: StatsRows<K>,
  playerIds: ReadonlySet<string>,
): boolean {
  const { definition } = STAT_CATEGORIES[category];
  return rows.some((row) => playerIds.has(row.user.id) && hasRecordedValue(definition, row));
}

const NO_CATEGORIES: readonly StatCategoryKey[] = [];

interface GameStatsProps {
  game: GameDetailFragment;
  currentUserId: string | null;
}

export function GameStats({ game, currentUserId }: GameStatsProps) {
  const t = useTranslations();
  const sectionId = useId();
  const headingId = useId();
  const openGroups = useOpenGroups(game);
  const [hasReadFailed, setHasReadFailed] = useState(false);

  const { canEnterStats: enterStats, canEnterOwnStats: enterOwnStats } = game;
  const viewer = useMemo(
    () => ({ userId: currentUserId, enterStats, enterOwnStats }),
    [currentUserId, enterStats, enterOwnStats],
  );
  const { sides, participationType } = game;
  const groups = useMemo(
    () => statsGroups({ sides, participationType }, t),
    [sides, participationType, t],
  );
  const categories: readonly StatCategoryKey[] = isKnownSport(game.sportType)
    ? SPORT_CATEGORIES[game.sportType]
    : NO_CATEGORIES;
  const playerIds = accountIds(sides);
  const failed = useFailedCategories(categories);
  const recorded = useRecordedCategories(categories, (category, rows) =>
    hasStatsOf(category, rows, playerIds),
  );
  if (!hasReadFailed && failed.length > 0) setHasReadFailed(true);

  const shown = categories.filter(
    (category) =>
      enterStats ||
      enterOwnStats ||
      failed.includes(category) ||
      recorded.includes(category),
  );

  if (shown.length === 0 && !hasReadFailed) return null;

  const sections =
    groups.length > 0 ? shown.filter((category) => !failed.includes(category)) : [];

  return (
    <section id={sectionId} aria-labelledby={headingId} className="mt-8 space-y-6">
      <TypographyH2 id={headingId} className="border-b-0 pb-0 text-2xl">
        {t("stats.title")}
      </TypographyH2>
      {sections.length === 0 && failed.length === 0 ? (
        <TypographyMuted>
          <NoStats
            needsAccounts={enterStats && areOnlyGuests(sides.flatMap((side) => side.athletes))}
          />
        </TypographyMuted>
      ) : null}
      {sections.map((category) => {
        const { sectionKey } = STAT_CATEGORIES[category];
        const sectionHeadingId = `${headingId}-${category}`;
        return (
          <div key={category} className="space-y-4">
            {sectionKey !== null ? (
              <TypographyH3 id={sectionHeadingId} className="text-xl">
                {t(sectionKey)}
              </TypographyH3>
            ) : null}
            {groups.map((group) => (
              <TeamGrid
                key={group.id}
                category={category}
                group={group}
                viewer={viewer}
                sectionHeadingId={sectionKey === null ? null : sectionHeadingId}
                openGroups={openGroups}
              />
            ))}
          </div>
        );
      })}
      {failed.length > 0 ? <PageLoadError headingId={sectionId} /> : null}
    </section>
  );
}
