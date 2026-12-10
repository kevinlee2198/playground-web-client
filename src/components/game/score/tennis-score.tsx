import { AnimatedScore } from "@/components/game/score/animated-score";
import { ParticipantName } from "@/components/game/score/participant-name";
import { getParticipantName } from "@/components/game/score/participant-utils";
import { cn } from "@/lib/utils";
import type {
  GameParticipant,
  TennisParticipantMetadata,
  TennisSetScore,
} from "@/lib/types/game";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

function formatSetScore(
  sideASet: TennisSetScore,
  sideBSet: TennisSetScore,
): string {
  const a = sideASet.gamesWon;
  const b = sideBSet.gamesWon;

  if (a === 7 && b === 6 && sideBSet.tiebreakPoints !== null) {
    return `${a}-${b}(${sideBSet.tiebreakPoints})`;
  }
  if (b === 7 && a === 6 && sideASet.tiebreakPoints !== null) {
    return `${a}(${sideASet.tiebreakPoints})-${b}`;
  }

  return `${a}-${b}`;
}

function getTennisMeta(
  participant: GameParticipant,
): TennisParticipantMetadata | null {
  const meta = participant.metadata;
  return meta?.__typename === "TennisParticipantMetadata" ? meta : null;
}

interface TennisScoreProps {
  participantA: GameParticipant;
  participantB: GameParticipant;
  statusPill?: ReactNode;
  size?: "sm" | "lg";
  showWinner?: boolean;
}

export function TennisScore({ participantA, participantB, statusPill, size = "sm", showWinner = false }: TennisScoreProps) {
  const t = useTranslations();
  const unnamedTeam = t("leagues.team.unnamed");
  const formerPlayer = t("game.participants.formerPlayer");
  const tennisA = getTennisMeta(participantA);
  const tennisB = getTennisMeta(participantB);
  const nameA = getParticipantName(participantA, unnamedTeam, formerPlayer);
  const nameB = getParticipantName(participantB, unnamedTeam, formerPlayer);

  const setsA = tennisA?.setsWon ?? 0;
  const setsB = tennisB?.setsWon ?? 0;

  const aWins = setsA > setsB;
  const bWins = setsB > setsA;

  const setScores =
    tennisA && tennisB && tennisA.sets.length > 0
      ? tennisA.sets.map((setA, i) => {
          const setB = tennisB.sets[i];
          return setB ? formatSetScore(setA, setB) : `${setA.gamesWon}-0`;
        })
      : null;

  const scoreClass = size === "lg" ? "text-5xl sm:text-6xl" : "text-3xl";
  const pillClass = size === "lg" ? "text-sm px-3 py-1" : "text-xs px-2 py-0.5";

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex-1 text-center min-w-0">
          <ParticipantName
            name={nameA}
            size={size}
            isWinner={showWinner && aWins}
            isLoser={showWinner && bWins}
          />
          <AnimatedScore value={setsA} winning={aWins} scoreClass={scoreClass} />
        </div>

        {statusPill ? <div className="shrink-0">{statusPill}</div> : null}

        <div className="flex-1 text-center min-w-0">
          <ParticipantName
            name={nameB}
            size={size}
            isWinner={showWinner && bWins}
            isLoser={showWinner && aWins}
          />
          <AnimatedScore value={setsB} winning={bWins} scoreClass={scoreClass} />
        </div>
      </div>

      {setScores ? (
        <div className="flex items-center justify-center gap-2">
          {setScores.map((score, i) => (
            <span
              key={`set-${i}`}
              className={cn(
                "rounded-full bg-muted font-medium text-muted-foreground tabular-nums",
                pillClass,
              )}
            >
              {score}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}
