"use client";

import {
  saveBaseballBattingStats,
  saveBaseballFieldingStats,
  saveBaseballPitchingStats,
} from "@/app/[locale]/game/baseball-stats-actions";
import { saveBasketballStats } from "@/app/[locale]/game/basketball-stats-actions";
import {
  saveFootballDefensiveStats,
  saveFootballOffensiveStats,
  saveFootballSpecialTeamsStats,
} from "@/app/[locale]/game/football-stats-actions";
import { savePickleballStats } from "@/app/[locale]/game/pickleball-stats-actions";
import { saveTennisStats } from "@/app/[locale]/game/tennis-stats-actions";
import { saveVolleyballStats } from "@/app/[locale]/game/volleyball-stats-actions";
import { BaseballBattingStatsForm } from "@/components/game/baseball-batting-stats-form";
import { BaseballFieldingStatsForm } from "@/components/game/baseball-fielding-stats-form";
import { BaseballPitchingStatsForm } from "@/components/game/baseball-pitching-stats-form";
import { BasketballStatsForm } from "@/components/game/basketball-stats-form";
import { CollapsibleStats } from "@/components/game/collapsible-stats";
import { FootballDefensiveStatsForm } from "@/components/game/football-defensive-stats-form";
import { FootballOffensiveStatsForm } from "@/components/game/football-offensive-stats-form";
import { FootballSpecialTeamsStatsForm } from "@/components/game/football-special-teams-stats-form";
import { PickleballStatsForm } from "@/components/game/pickleball-stats-form";
import { deriveTeamName } from "@/components/game/score/participant-utils";
import { StatsTable, type StatsCategory } from "@/components/game/stats-table";
import { PageLoadError } from "@/components/playground/page-load-error";
import { TennisStatsForm } from "@/components/game/tennis-stats-form";
import { VolleyballStatsForm } from "@/components/game/volleyball-stats-form";
import { TypographyH4 } from "@/components/ui/typography";
import {
  baseballBattingStatsDefinition,
  baseballFieldingStatsDefinition,
  baseballPitchingStatsDefinition,
} from "@/lib/stats/baseball";
import { GameStatus, SportType } from "@/graphql/enums.generated";
import { basketballStatsDefinition } from "@/lib/stats/basketball";
import {
  footballDefensiveStatsDefinition,
  footballOffensiveStatsDefinition,
  footballSpecialTeamsStatsDefinition,
} from "@/lib/stats/football";
import { pickleballStatsDefinition } from "@/lib/stats/pickleball";
import { tennisStatsDefinition } from "@/lib/stats/tennis";
import { volleyballStatsDefinition } from "@/lib/stats/volleyball";
import type { GameUserFragment } from "@/graphql/game.generated";
import type {
  BaseballBattingStatsRowFragment,
  BaseballFieldingStatsRowFragment,
  BaseballPitchingStatsRowFragment,
} from "@/lib/stats/baseball.generated";
import type { BasketballStatsRowFragment } from "@/lib/stats/basketball.generated";
import type {
  FootballDefensiveStatsRowFragment,
  FootballOffensiveStatsRowFragment,
  FootballSpecialTeamsStatsRowFragment,
} from "@/lib/stats/football.generated";
import type { PickleballStatsRowFragment } from "@/lib/stats/pickleball.generated";
import type { TennisStatsRowFragment } from "@/lib/stats/tennis.generated";
import type { VolleyballStatsRowFragment } from "@/lib/stats/volleyball.generated";
import { isUserRef, type UserRef } from "@/lib/types/game";
import type { StatsNode } from "@/lib/types/stats/base";
import { useTranslations } from "next-intl";
import { type ReactElement, type ReactNode, useId } from "react";
import type { GameDetailFragment } from "./live/game-detail-client.generated";

const BASKETBALL = {
  definition: basketballStatsDefinition,
  save: saveBasketballStats,
  EditForm: BasketballStatsForm,
};
const PICKLEBALL = {
  definition: pickleballStatsDefinition,
  save: savePickleballStats,
  EditForm: PickleballStatsForm,
};
const TENNIS = {
  definition: tennisStatsDefinition,
  save: saveTennisStats,
  EditForm: TennisStatsForm,
};
const VOLLEYBALL = {
  definition: volleyballStatsDefinition,
  save: saveVolleyballStats,
  EditForm: VolleyballStatsForm,
};
const BASEBALL_BATTING = {
  definition: baseballBattingStatsDefinition,
  save: saveBaseballBattingStats,
  EditForm: BaseballBattingStatsForm,
};
const BASEBALL_PITCHING = {
  definition: baseballPitchingStatsDefinition,
  save: saveBaseballPitchingStats,
  EditForm: BaseballPitchingStatsForm,
};
const BASEBALL_FIELDING = {
  definition: baseballFieldingStatsDefinition,
  save: saveBaseballFieldingStats,
  EditForm: BaseballFieldingStatsForm,
};
const FOOTBALL_OFFENSIVE = {
  definition: footballOffensiveStatsDefinition,
  save: saveFootballOffensiveStats,
  EditForm: FootballOffensiveStatsForm,
};
const FOOTBALL_DEFENSIVE = {
  definition: footballDefensiveStatsDefinition,
  save: saveFootballDefensiveStats,
  EditForm: FootballDefensiveStatsForm,
};
const FOOTBALL_SPECIAL_TEAMS = {
  definition: footballSpecialTeamsStatsDefinition,
  save: saveFootballSpecialTeamsStats,
  EditForm: FootballSpecialTeamsStatsForm,
};

const TEAM_TABLES = "space-y-4 [content-visibility:auto] [contain-intrinsic-size:0_200px]";

function StatsSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className={TEAM_TABLES}>
      <TypographyH4>{title}</TypographyH4>
      {children}
    </div>
  );
}

export type StatsRows<T> = { node: T }[] | null;

export interface GameStatsRows {
  basketballStats?: StatsRows<BasketballStatsRowFragment>;
  pickleballStats?: StatsRows<PickleballStatsRowFragment>;
  tennisStats?: StatsRows<TennisStatsRowFragment>;
  footballOffensiveStats?: StatsRows<FootballOffensiveStatsRowFragment>;
  footballDefensiveStats?: StatsRows<FootballDefensiveStatsRowFragment>;
  footballSpecialTeamsStats?: StatsRows<FootballSpecialTeamsStatsRowFragment>;
  baseballBattingStats?: StatsRows<BaseballBattingStatsRowFragment>;
  baseballPitchingStats?: StatsRows<BaseballPitchingStatsRowFragment>;
  baseballFieldingStats?: StatsRows<BaseballFieldingStatsRowFragment>;
  volleyballStats?: StatsRows<VolleyballStatsRowFragment>;
}

interface GameStatsProps extends GameStatsRows {
  game: GameDetailFragment;
  currentUserId: string | null;
}

function hasSection(allStats: unknown[] | null | undefined): boolean {
  return allStats === null || Boolean(allStats?.length);
}

interface TeamStatsGroup<T extends StatsNode> {
  teamName: string;
  users: UserRef[];
  memberCount: number;
  stats: { node: T }[];
}

function groupByTeam<T extends StatsNode<GameUserFragment>>(
  game: GameDetailFragment,
  allStats: { node: T }[],
  fallbackGroupName: string,
  fallbackTeamName: string,
): TeamStatsGroup<T & { user: UserRef }>[] {
  type UserRow = { node: T & { user: UserRef } };

  function groupOf(teamName: string, members: GameUserFragment[]): TeamStatsGroup<T & { user: UserRef }> {
    const users = members.filter(isUserRef);
    const userIds = new Set(users.map((u) => u.id));
    const rows = allStats.filter(
      (edge): edge is UserRow => isUserRef(edge.node.user) && userIds.has(edge.node.user.id),
    );
    return {
      teamName,
      users,
      memberCount: members.length,
      stats: rows.length === allStats.length ? (allStats as UserRow[]) : rows,
    };
  }

  const teams: TeamStatsGroup<T & { user: UserRef }>[] = [];
  for (const edge of game.participants.edges) {
    if (edge.node.__typename === "TeamInstance") {
      const team = edge.node;
      teams.push(groupOf(deriveTeamName(team, fallbackTeamName), team.roster));
    }
  }

  if (teams.length === 0) {
    const sides: GameUserFragment[] = [];
    for (const edge of game.participants.edges) {
      if (edge.node.__typename === "IndividualParticipant") {
        const { participant } = edge.node;
        if (participant !== null && participant.__typename !== "GuestParticipant") {
          sides.push(participant);
        }
      }
    }
    if (sides.some(isUserRef)) {
      return [groupOf(fallbackGroupName, sides)];
    }
  }

  return teams;
}

export function GameStats({
  game,
  basketballStats,
  pickleballStats,
  tennisStats,
  footballOffensiveStats,
  footballDefensiveStats,
  footballSpecialTeamsStats,
  baseballBattingStats,
  baseballPitchingStats,
  baseballFieldingStats,
  volleyballStats,
  currentUserId,
}: GameStatsProps) {
  const t = useTranslations();
  const areaId = useId();

  if (
    game.gameStatus === GameStatus.SCHEDULED ||
    game.gameStatus === GameStatus.CANCELLED
  ) {
    return null;
  }

  const defaultOpen =
    game.viewerCan.enterStats && game.gameStatus === GameStatus.COMPLETE;

  const fallbackGroupName = t("game.stats.title");
  const fallbackTeamName = t("leagues.team.unnamed");

  function teamTables<
    N extends string,
    F extends string,
    S extends StatsNode<GameUserFragment> & Record<N, number | null> & Record<F, boolean | null>,
  >(allStats: StatsRows<S> | undefined, category: StatsCategory<S & { user: UserRef }, N, F>) {
    if (allStats === null) return <PageLoadError headingId={areaId} />;

    return groupByTeam(game, allStats ?? [], fallbackGroupName, fallbackTeamName).map((group) => (
      <CollapsibleStats
        key={group.teamName}
        teamName={group.teamName}
        memberCount={group.memberCount}
        defaultOpen={defaultOpen}
      >
        <StatsTable
          category={category}
          gameId={game.id}
          teamName={group.teamName}
          stats={group.stats}
          gameStatus={game.gameStatus}
          availableUsers={group.users}
          canEnterStats={game.viewerCan.enterStats}
          canEnterOwnStats={game.viewerCan.enterOwnStats}
          currentUserId={currentUserId}
        />
      </CollapsibleStats>
    ));
  }

  function statsArea(className: string, children: ReactNode) {
    return (
      <div id={areaId} role="group" aria-label={fallbackGroupName} className={className}>
        {children}
      </div>
    );
  }

  function singleCategory(allStats: unknown[] | null | undefined, tables: ReactElement | ReactElement[]) {
    if (Array.isArray(tables) && tables.length === 0) return null;

    return statsArea(
      TEAM_TABLES,
      <>
        {allStats === null ? <TypographyH4>{fallbackGroupName}</TypographyH4> : null}
        {tables}
      </>,
    );
  }

  switch (game.sportType) {
    case SportType.BASKETBALL:
      return singleCategory(basketballStats, teamTables(basketballStats, BASKETBALL));
    case SportType.PICKLEBALL:
      return singleCategory(pickleballStats, teamTables(pickleballStats, PICKLEBALL));
    case SportType.TENNIS:
      return singleCategory(tennisStats, teamTables(tennisStats, TENNIS));
    case SportType.VOLLEYBALL:
      return singleCategory(volleyballStats, teamTables(volleyballStats, VOLLEYBALL));
    case SportType.BASEBALL:
      if (![baseballBattingStats, baseballPitchingStats, baseballFieldingStats].some(hasSection)) {
        return null;
      }
      return statsArea(
        "space-y-6",
        <>
          {hasSection(baseballBattingStats) ? (
            <StatsSection title={t("game.stats.baseball.sections.batting")}>
              {teamTables(baseballBattingStats, BASEBALL_BATTING)}
            </StatsSection>
          ) : null}
          {hasSection(baseballPitchingStats) ? (
            <StatsSection title={t("game.stats.baseball.sections.pitching")}>
              {teamTables(baseballPitchingStats, BASEBALL_PITCHING)}
            </StatsSection>
          ) : null}
          {hasSection(baseballFieldingStats) ? (
            <StatsSection title={t("game.stats.baseball.sections.fielding")}>
              {teamTables(baseballFieldingStats, BASEBALL_FIELDING)}
            </StatsSection>
          ) : null}
        </>,
      );
    case SportType.FOOTBALL:
      if (![footballOffensiveStats, footballDefensiveStats, footballSpecialTeamsStats].some(hasSection)) {
        return null;
      }
      return statsArea(
        "space-y-6",
        <>
          {hasSection(footballOffensiveStats) ? (
            <StatsSection title={t("game.stats.football.sections.offensive")}>
              {teamTables(footballOffensiveStats, FOOTBALL_OFFENSIVE)}
            </StatsSection>
          ) : null}
          {hasSection(footballDefensiveStats) ? (
            <StatsSection title={t("game.stats.football.sections.defensive")}>
              {teamTables(footballDefensiveStats, FOOTBALL_DEFENSIVE)}
            </StatsSection>
          ) : null}
          {hasSection(footballSpecialTeamsStats) ? (
            <StatsSection title={t("game.stats.football.sections.specialTeams")}>
              {teamTables(footballSpecialTeamsStats, FOOTBALL_SPECIAL_TEAMS)}
            </StatsSection>
          ) : null}
        </>,
      );
    default:
      game.sportType satisfies never;
      return null;
  }
}
