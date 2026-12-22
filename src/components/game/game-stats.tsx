"use client";

import { CollapsibleStats } from "@/components/game/collapsible-stats";
import { deriveTeamName } from "@/components/game/score/participant-utils";
import { StatsTable } from "@/components/game/stats-table";
import { PageLoadError } from "@/components/playground/page-load-error";
import { TypographyH2, TypographyH3, TypographyMuted } from "@/components/ui/typography";
import { GameStatus } from "@/graphql/enums.generated";
import type { GameUserFragment } from "@/graphql/game.generated";
import { isKnownSport } from "@/lib/constants";
import {
  type GameStatsSnapshot,
  SPORT_CATEGORIES,
  STAT_CATEGORIES,
  type StatCategoryKey,
  type StatsRows,
} from "@/lib/stats/categories";
import { isUserRef } from "@/lib/types/game";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import type { GameDetailFragment } from "./live/game-detail-client.generated";

interface StatsGroup {
  id: string;
  name: string;
  memberCount: number;
  userIds: ReadonlySet<string>;
}

function groupOf(id: string, name: string, members: GameUserFragment[]): StatsGroup {
  return {
    id,
    name,
    memberCount: members.length,
    userIds: new Set(members.filter(isUserRef).map((user) => user.id)),
  };
}

function statsGroups(
  game: GameDetailFragment,
  sidesName: string,
  unnamedTeam: string,
): StatsGroup[] {
  const participants = game.participants.edges.map((edge) => edge.node);
  const teams = participants.filter((node) => node.__typename === "TeamInstance");
  if (teams.length > 0) {
    return teams.map((team) => groupOf(team.id, deriveTeamName(team, unnamedTeam), team.roster));
  }

  const sides = participants
    .filter((node) => node.__typename === "IndividualParticipant")
    .map((node) => node.participant)
    .filter((side) => side !== null && side.__typename !== "GuestParticipant");
  return sides.some(isUserRef) ? [groupOf("sides", sidesName, sides)] : [];
}

function useOpenGroups({ viewerCan: { enterStats }, gameStatus }: GameDetailFragment) {
  const [choices, setChoices] = useState<Readonly<Record<string, boolean>>>({});
  const [openByDefault, setOpenByDefault] = useState(
    enterStats && gameStatus !== GameStatus.FINALIZED,
  );
  const [couldEnterStats, setCouldEnterStats] = useState(enterStats);

  if (couldEnterStats !== enterStats) {
    setCouldEnterStats(enterStats);
    if (enterStats) setOpenByDefault(true);
  }

  return {
    isOpen: (key: string) => choices[key] ?? openByDefault,
    choose: (key: string, open: boolean) =>
      setChoices((previous) => ({ ...previous, [key]: open })),
  };
}

interface TeamTablesProps<K extends StatCategoryKey> {
  category: K;
  rows: StatsRows<K>;
  groups: StatsGroup[];
  headingLevel: 3 | 4;
  openGroups: ReturnType<typeof useOpenGroups>;
}

function TeamTables<K extends StatCategoryKey>({
  category,
  rows,
  groups,
  headingLevel,
  openGroups,
}: TeamTablesProps<K>) {
  return groups.map((group) => {
    const key = `${category}:${group.id}`;
    return (
      <CollapsibleStats
        key={key}
        headingLevel={headingLevel}
        teamName={group.name}
        memberCount={group.memberCount}
        open={openGroups.isOpen(key)}
        onOpenChange={(open) => openGroups.choose(key, open)}
      >
        <StatsTable
          definition={STAT_CATEGORIES[category].definition}
          teamName={group.name}
          rows={rows.filter((row) => group.userIds.has(row.user.id))}
        />
      </CollapsibleStats>
    );
  });
}

interface GameStatsProps {
  game: GameDetailFragment;
  stats: GameStatsSnapshot;
}

export function GameStats({ game, stats }: GameStatsProps) {
  const t = useTranslations();
  const sectionId = useId();
  const headingId = useId();
  const openGroups = useOpenGroups(game);
  const [hasReadFailed, setHasReadFailed] = useState(false);

  const groups = statsGroups(game, t("game.stats.players"), t("leagues.team.unnamed"));
  const canEnter = game.viewerCan.enterStats || game.viewerCan.enterOwnStats;
  const categories: readonly StatCategoryKey[] = isKnownSport(game.sportType)
    ? SPORT_CATEGORIES[game.sportType]
    : [];
  if (!hasReadFailed && categories.some((category) => stats[category] === null)) {
    setHasReadFailed(true);
  }

  const shown = categories.filter((category) => {
    const rows = stats[category];
    return (
      canEnter ||
      rows === null ||
      rows?.some((row) => groups.some((group) => group.userIds.has(row.user.id)))
    );
  });

  if (shown.length === 0 && !hasReadFailed) return null;

  const sections =
    groups.length > 0 ? shown : shown.filter((category) => stats[category] === null);

  return (
    <section id={sectionId} aria-labelledby={headingId} className="mt-8 space-y-6">
      <TypographyH2 id={headingId} className="border-b-0 pb-0 text-2xl">
        {t("game.stats.title")}
      </TypographyH2>
      {sections.length === 0 ? (
        <TypographyMuted>{t("game.stats.noStats")}</TypographyMuted>
      ) : null}
      {sections.map((category) => {
        const { sectionKey } = STAT_CATEGORIES[category];
        const rows = stats[category];
        return (
          <div key={category} className="space-y-4">
            {sectionKey !== null ? (
              <TypographyH3 className="text-xl">{t(sectionKey)}</TypographyH3>
            ) : null}
            {rows === null ? (
              <PageLoadError headingId={sectionId} />
            ) : (
              <TeamTables
                category={category}
                rows={rows ?? []}
                groups={groups}
                headingLevel={sectionKey === null ? 3 : 4}
                openGroups={openGroups}
              />
            )}
          </div>
        );
      })}
    </section>
  );
}
