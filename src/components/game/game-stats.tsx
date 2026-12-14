"use client";

import { BasketballStatsTable } from "@/components/game/basketball-stats-table";
import { CollapsibleStats } from "@/components/game/collapsible-stats";
import { deriveTeamName } from "@/components/game/score/participant-utils";
import { FootballDefensiveStatsTable } from "@/components/game/football-defensive-stats-table";
import { FootballOffensiveStatsTable } from "@/components/game/football-offensive-stats-table";
import { FootballSpecialTeamsStatsTable } from "@/components/game/football-special-teams-stats-table";
import { BaseballBattingStatsTable } from "@/components/game/baseball-batting-stats-table";
import { BaseballPitchingStatsTable } from "@/components/game/baseball-pitching-stats-table";
import { BaseballFieldingStatsTable } from "@/components/game/baseball-fielding-stats-table";
import { PickleballStatsTable } from "@/components/game/pickleball-stats-table";
import { TennisStatsTable } from "@/components/game/tennis-stats-table";
import { VolleyballStatsTable } from "@/components/game/volleyball-stats-table";
import { TypographyH4 } from "@/components/ui/typography";
import { GameStatus, SportType } from "@/lib/constants";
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
  currentUserId: number | null;
}

interface TeamStatsGroup<T extends StatsNode> {
  teamName: string;
  users: UserRef[];
  stats: { node: T }[];
}

function groupByTeam<T extends StatsNode<GameUser>>(
  game: GameDetail,
  allStats: { node: T }[],
  fallbackGroupName: string,
  fallbackTeamName: string,
): TeamStatsGroup<T & { user: UserRef }>[] {
  function rowsOf(users: UserRef[]): { node: T & { user: UserRef } }[] {
    const userIds = new Set(users.map((u) => u.id));
    return allStats.filter(
      (edge): edge is { node: T & { user: UserRef } } =>
        isUserRef(edge.node.user) && userIds.has(edge.node.user.id),
    );
  }

  const teams: { name: string; users: UserRef[] }[] = [];
  for (const edge of game.participants.edges) {
    if (edge.node.__typename === "TeamInstance") {
      const team = edge.node as TeamInstanceDetail;
      teams.push({
        name: deriveTeamName(team, fallbackTeamName),
        users: team.roster.filter(isUserRef),
      });
    }
  }

  if (teams.length === 0) {
    const individualUsers: UserRef[] = [];
    for (const edge of game.participants.edges) {
      if (edge.node.__typename === "IndividualParticipant") {
        const participant = (edge.node as IndividualParticipantNode)
          .participant;
        if (isUserRef(participant)) {
          individualUsers.push(participant);
        }
      }
    }
    if (individualUsers.length > 0) {
      return [{
        teamName: fallbackGroupName,
        users: individualUsers,
        stats: rowsOf(individualUsers),
      }];
    }
  }

  return teams.map((team) => ({
    teamName: team.name,
    users: team.users,
    stats: rowsOf(team.users),
  }));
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
    game.sportType !== SportType.BASKETBALL &&
    game.sportType !== SportType.PICKLEBALL &&
    game.sportType !== SportType.TENNIS &&
    game.sportType !== SportType.FOOTBALL &&
    game.sportType !== SportType.BASEBALL &&
    game.sportType !== SportType.VOLLEYBALL
  ) {
    return null;
  }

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

  if (game.sportType === SportType.BASEBALL) {
    return (
      <div className="space-y-6">
        {baseballBattingStats && baseballBattingStats.length > 0 && (
          <div className="space-y-4 [content-visibility:auto] [contain-intrinsic-size:0_200px]">
            <TypographyH4>{t("game.stats.baseball.sections.batting")}</TypographyH4>
            {groupByTeam(game, baseballBattingStats, fallbackGroupName, fallbackTeamName).map((group) => (
              <CollapsibleStats
                key={group.teamName}
                teamName={group.teamName}
                memberCount={group.stats.length || group.users.length}
                defaultOpen={defaultOpen}
              >
                <BaseballBattingStatsTable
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
            ))}
          </div>
        )}
        {baseballPitchingStats && baseballPitchingStats.length > 0 && (
          <div className="space-y-4 [content-visibility:auto] [contain-intrinsic-size:0_200px]">
            <TypographyH4>{t("game.stats.baseball.sections.pitching")}</TypographyH4>
            {groupByTeam(game, baseballPitchingStats, fallbackGroupName, fallbackTeamName).map((group) => (
              <CollapsibleStats
                key={group.teamName}
                teamName={group.teamName}
                memberCount={group.stats.length || group.users.length}
                defaultOpen={defaultOpen}
              >
                <BaseballPitchingStatsTable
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
            ))}
          </div>
        )}
        {baseballFieldingStats && baseballFieldingStats.length > 0 && (
          <div className="space-y-4 [content-visibility:auto] [contain-intrinsic-size:0_200px]">
            <TypographyH4>{t("game.stats.baseball.sections.fielding")}</TypographyH4>
            {groupByTeam(game, baseballFieldingStats, fallbackGroupName, fallbackTeamName).map((group) => (
              <CollapsibleStats
                key={group.teamName}
                teamName={group.teamName}
                memberCount={group.stats.length || group.users.length}
                defaultOpen={defaultOpen}
              >
                <BaseballFieldingStatsTable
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
            ))}
          </div>
        )}
      </div>
    );
  }

  if (game.sportType === SportType.FOOTBALL) {
    return (
      <div className="space-y-6">
        {footballOffensiveStats && footballOffensiveStats.length > 0 && (
          <div className="space-y-4 [content-visibility:auto] [contain-intrinsic-size:0_200px]">
            <TypographyH4>{t("game.stats.football.sections.offensive")}</TypographyH4>
            {groupByTeam(game, footballOffensiveStats, fallbackGroupName, fallbackTeamName).map((group) => (
              <CollapsibleStats
                key={group.teamName}
                teamName={group.teamName}
                memberCount={group.stats.length || group.users.length}
                defaultOpen={defaultOpen}
              >
                <FootballOffensiveStatsTable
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
            ))}
          </div>
        )}
        {footballDefensiveStats && footballDefensiveStats.length > 0 && (
          <div className="space-y-4 [content-visibility:auto] [contain-intrinsic-size:0_200px]">
            <TypographyH4>{t("game.stats.football.sections.defensive")}</TypographyH4>
            {groupByTeam(game, footballDefensiveStats, fallbackGroupName, fallbackTeamName).map((group) => (
              <CollapsibleStats
                key={group.teamName}
                teamName={group.teamName}
                memberCount={group.stats.length || group.users.length}
                defaultOpen={defaultOpen}
              >
                <FootballDefensiveStatsTable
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
            ))}
          </div>
        )}
        {footballSpecialTeamsStats && footballSpecialTeamsStats.length > 0 && (
          <div className="space-y-4 [content-visibility:auto] [contain-intrinsic-size:0_200px]">
            <TypographyH4>{t("game.stats.football.sections.specialTeams")}</TypographyH4>
            {groupByTeam(game, footballSpecialTeamsStats, fallbackGroupName, fallbackTeamName).map((group) => (
              <CollapsibleStats
                key={group.teamName}
                teamName={group.teamName}
                memberCount={group.stats.length || group.users.length}
                defaultOpen={defaultOpen}
              >
                <FootballSpecialTeamsStatsTable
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
            ))}
          </div>
        )}
      </div>
    );
  }

  function renderTable(group: TeamStatsGroup<StatsNode>) {
    const sharedProps = {
      gameId: game.id,
      teamName: group.teamName,
      gameStatus: game.gameStatus,
      availableUsers: group.users,
      canEnterStats: game.viewerCan.enterStats,
      canEnterOwnStats: game.viewerCan.enterOwnStats,
      currentUserId,
    };

    if (game.sportType === SportType.PICKLEBALL) {
      return (
        <PickleballStatsTable
          {...sharedProps}
          stats={group.stats as { node: PickleballStatsNode }[]}
        />
      );
    }

    if (game.sportType === SportType.TENNIS) {
      return (
        <TennisStatsTable
          {...sharedProps}
          stats={group.stats as { node: TennisStatsNode }[]}
        />
      );
    }

    if (game.sportType === SportType.VOLLEYBALL) {
      return (
        <VolleyballStatsTable
          {...sharedProps}
          stats={group.stats as { node: VolleyballStatsNode }[]}
        />
      );
    }

    return (
      <BasketballStatsTable
        {...sharedProps}
        stats={group.stats as { node: BasketballStatsNode }[]}
      />
    );
  }

  function getStatsForSport(): { node: StatsNode<GameUser> }[] {
    if (game.sportType === SportType.PICKLEBALL && pickleballStats) return pickleballStats;
    if (game.sportType === SportType.TENNIS && tennisStats) return tennisStats;
    if (game.sportType === SportType.VOLLEYBALL && volleyballStats) return volleyballStats;
    return basketballStats ?? [];
  }

  const teamGroups = groupByTeam(game, getStatsForSport(), fallbackGroupName, fallbackTeamName);

  return (
    <div className="space-y-4 [content-visibility:auto] [contain-intrinsic-size:0_200px]">
      {teamGroups.map((group) => (
        <CollapsibleStats
          key={group.teamName}
          teamName={group.teamName}
          memberCount={group.stats.length || group.users.length}
          defaultOpen={defaultOpen}
        >
          {renderTable(group)}
        </CollapsibleStats>
      ))}
    </div>
  );
}
