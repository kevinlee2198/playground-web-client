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
import {
  isUserRef,
  type GameDetail,
  type GameUser,
  type IndividualParticipantNode,
  type TeamInstanceDetail,
  type UserRef,
} from "@/lib/types/game";
import type { BasketballStatsNode } from "@/lib/types/stats/basketball";
import type { StatsNode } from "@/lib/types/stats/base";
import type { PickleballStatsNode } from "@/lib/types/stats/pickleball";
import type { TennisStatsNode } from "@/lib/types/stats/tennis";
import type {
  FootballDefensiveStatsNode,
  FootballOffensiveStatsNode,
  FootballSpecialTeamsStatsNode,
} from "@/lib/types/stats/football";
import type {
  BaseballBattingStatsNode,
  BaseballPitchingStatsNode,
  BaseballFieldingStatsNode,
} from "@/lib/types/stats/baseball";
import type { VolleyballStatsNode } from "@/lib/types/stats/volleyball";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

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

interface GameStatsProps {
  game: GameDetail;
  basketballStats?: { node: BasketballStatsNode<GameUser> }[];
  pickleballStats?: { node: PickleballStatsNode<GameUser> }[];
  tennisStats?: { node: TennisStatsNode<GameUser> }[];
  footballOffensiveStats?: { node: FootballOffensiveStatsNode<GameUser> }[];
  footballDefensiveStats?: { node: FootballDefensiveStatsNode<GameUser> }[];
  footballSpecialTeamsStats?: { node: FootballSpecialTeamsStatsNode<GameUser> }[];
  baseballBattingStats?: { node: BaseballBattingStatsNode<GameUser> }[];
  baseballPitchingStats?: { node: BaseballPitchingStatsNode<GameUser> }[];
  baseballFieldingStats?: { node: BaseballFieldingStatsNode<GameUser> }[];
  volleyballStats?: { node: VolleyballStatsNode<GameUser> }[];
  currentUserId: string | null;
}

interface TeamStatsGroup<T extends StatsNode> {
  teamName: string;
  users: UserRef[];
  memberCount: number;
  stats: { node: T }[];
}

function groupByTeam<T extends StatsNode<GameUser>>(
  game: GameDetail,
  allStats: { node: T }[],
  fallbackGroupName: string,
  fallbackTeamName: string,
): TeamStatsGroup<T & { user: UserRef }>[] {
  type UserRow = { node: T & { user: UserRef } };

  function groupOf(teamName: string, members: GameUser[]): TeamStatsGroup<T & { user: UserRef }> {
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
      const team = edge.node as TeamInstanceDetail;
      teams.push(groupOf(deriveTeamName(team, fallbackTeamName), team.roster));
    }
  }

  if (teams.length === 0) {
    const sides: GameUser[] = [];
    for (const edge of game.participants.edges) {
      if (edge.node.__typename === "IndividualParticipant") {
        const participant = (edge.node as IndividualParticipantNode)
          .participant;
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
    S extends StatsNode<GameUser> & Record<N, number | null> & Record<F, boolean | null>,
  >(allStats: { node: S }[], category: StatsCategory<S & { user: UserRef }, N, F>) {
    return groupByTeam(game, allStats, fallbackGroupName, fallbackTeamName).map((group) => (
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

  switch (game.sportType) {
    case SportType.BASKETBALL:
      return <div className={TEAM_TABLES}>{teamTables(basketballStats ?? [], BASKETBALL)}</div>;
    case SportType.PICKLEBALL:
      return <div className={TEAM_TABLES}>{teamTables(pickleballStats ?? [], PICKLEBALL)}</div>;
    case SportType.TENNIS:
      return <div className={TEAM_TABLES}>{teamTables(tennisStats ?? [], TENNIS)}</div>;
    case SportType.VOLLEYBALL:
      return <div className={TEAM_TABLES}>{teamTables(volleyballStats ?? [], VOLLEYBALL)}</div>;
    case SportType.BASEBALL:
      return (
        <div className="space-y-6">
          {baseballBattingStats?.length ? (
            <StatsSection title={t("game.stats.baseball.sections.batting")}>
              {teamTables(baseballBattingStats, BASEBALL_BATTING)}
            </StatsSection>
          ) : null}
          {baseballPitchingStats?.length ? (
            <StatsSection title={t("game.stats.baseball.sections.pitching")}>
              {teamTables(baseballPitchingStats, BASEBALL_PITCHING)}
            </StatsSection>
          ) : null}
          {baseballFieldingStats?.length ? (
            <StatsSection title={t("game.stats.baseball.sections.fielding")}>
              {teamTables(baseballFieldingStats, BASEBALL_FIELDING)}
            </StatsSection>
          ) : null}
        </div>
      );
    case SportType.FOOTBALL:
      return (
        <div className="space-y-6">
          {footballOffensiveStats?.length ? (
            <StatsSection title={t("game.stats.football.sections.offensive")}>
              {teamTables(footballOffensiveStats, FOOTBALL_OFFENSIVE)}
            </StatsSection>
          ) : null}
          {footballDefensiveStats?.length ? (
            <StatsSection title={t("game.stats.football.sections.defensive")}>
              {teamTables(footballDefensiveStats, FOOTBALL_DEFENSIVE)}
            </StatsSection>
          ) : null}
          {footballSpecialTeamsStats?.length ? (
            <StatsSection title={t("game.stats.football.sections.specialTeams")}>
              {teamTables(footballSpecialTeamsStats, FOOTBALL_SPECIAL_TEAMS)}
            </StatsSection>
          ) : null}
        </div>
      );
    default:
      game.sportType satisfies never;
      return null;
  }
}
