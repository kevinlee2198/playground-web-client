import { AnimatedScore } from "@/components/game/score/animated-score";
import { ParticipantName } from "@/components/game/score/participant-name";
import { getParticipantName } from "@/components/game/score/participant-utils";
import { RollingScore } from "@/components/game/score/rolling-score";
import { cn } from "@/lib/utils";
import type {
  GameParticipantFragment,
  ParticipantMetadata_TennisParticipantMetadata_Fragment,
} from "@/graphql/game.generated";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

type TennisSet = ParticipantMetadata_TennisParticipantMetadata_Fragment["sets"][number];

interface SetScore {
  gamesA: number;
  gamesB: number;
  tiebreakA: number | null;
  tiebreakB: number | null;
}

function toSetScore(
  sideASet: TennisSet,
  sideBSet: TennisSet | undefined,
): SetScore {
  const a = sideASet.gamesWon;
  if (!sideBSet) return { gamesA: a, gamesB: 0, tiebreakA: null, tiebreakB: null };

  const b = sideBSet.gamesWon;
  return {
    gamesA: a,
    gamesB: b,
    tiebreakA: b === 7 && a === 6 ? sideASet.tiebreakPoints : null,
    tiebreakB: a === 7 && b === 6 ? sideBSet.tiebreakPoints : null,
  };
}

function Tiebreak({ points }: { points: number | null }) {
  if (points === null) return null;
  return (
    <>
      {"("}
      <RollingScore value={points} />
      {")"}
    </>
  );
}

function getTennisMeta(
  participant: GameParticipantFragment,
): ParticipantMetadata_TennisParticipantMetadata_Fragment | null {
  const meta = participant.metadata;
  return meta?.__typename === "TennisParticipantMetadata" ? meta : null;
}

interface TennisScoreProps {
  participantA: GameParticipantFragment;
  participantB: GameParticipantFragment;
  statusPill?: ReactNode;
  size?: "sm" | "lg";
  showWinner?: boolean;
}

export function TennisScore({ participantA, participantB, statusPill, size = "sm", showWinner = false }: TennisScoreProps) {
  const t = useTranslations();
  const tennisA = getTennisMeta(participantA);
  const tennisB = getTennisMeta(participantB);
  const nameA = getParticipantName(participantA, t);
  const nameB = getParticipantName(participantB, t);

  const setsA = tennisA?.setsWon ?? 0;
  const setsB = tennisB?.setsWon ?? 0;

  const aWins = setsA > setsB;
  const bWins = setsB > setsA;

  const setScores =
    tennisA && tennisB && tennisA.sets.length > 0
      ? tennisA.sets.map((setA, i) => toSetScore(setA, tennisB.sets[i]))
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
              <RollingScore value={score.gamesA} />
              <Tiebreak points={score.tiebreakA} />
              {"-"}
              <RollingScore value={score.gamesB} />
              <Tiebreak points={score.tiebreakB} />
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}
