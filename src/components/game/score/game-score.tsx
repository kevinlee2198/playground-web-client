import { AnimatedScore } from "@/components/game/score/animated-score";
import { ParticipantName } from "@/components/game/score/participant-name";
import { getParticipantName } from "@/components/game/score/participant-utils";
import { RollingScore } from "@/components/game/score/rolling-score";
import type { SidesScore } from "@/components/game/score/side-scores";
import { TypographySmall } from "@/components/ui/typography";
import type { GameParticipantFragment } from "@/graphql/game.generated";
import { cn } from "@/lib/utils";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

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

interface SideTotalProps {
  name: string;
  total: number;
  otherTotal: number;
  size: "sm" | "lg";
  showWinner: boolean;
}

function SideTotal({ name, total, otherTotal, size, showWinner }: SideTotalProps) {
  const isWinner = showWinner && total > otherTotal;

  return (
    <div className="flex-1 text-center min-w-0">
      <ParticipantName
        name={name}
        size={size}
        isWinner={isWinner}
        isLoser={showWinner && total < otherTotal}
      />
      <AnimatedScore
        value={total}
        winning={isWinner}
        scoreClass={size === "lg" ? "text-5xl sm:text-6xl" : "text-3xl"}
      />
    </div>
  );
}

interface GameScoreProps {
  score: SidesScore;
  participantA: GameParticipantFragment;
  participantB: GameParticipantFragment;
  statusPill?: ReactNode;
  size?: "sm" | "lg";
  showResult: boolean;
}

export function GameScore({
  score: { totalA, totalB, sets },
  participantA,
  participantB,
  statusPill,
  size = "sm",
  showResult,
}: GameScoreProps) {
  const t = useTranslations();

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <SideTotal
          name={getParticipantName(participantA, t)}
          total={totalA}
          otherTotal={totalB}
          size={size}
          showWinner={showResult}
        />
        {statusPill ? <div className="shrink-0">{statusPill}</div> : null}
        <SideTotal
          name={getParticipantName(participantB, t)}
          total={totalB}
          otherTotal={totalA}
          size={size}
          showWinner={showResult}
        />
      </div>

      {showResult && totalA === totalB ? (
        <TypographySmall
          as="p"
          className={cn("text-center font-semibold", size === "lg" && "text-base")}
        >
          {t("game.scoreboard.tie")}
        </TypographySmall>
      ) : null}

      {sets.length > 0 ? (
        <div className="flex flex-wrap items-center justify-center gap-2">
          {sets.map(({ a, b, tiebreakA, tiebreakB }, index) => (
            <span
              key={index}
              className={cn(
                "rounded-full bg-muted font-medium whitespace-nowrap text-muted-foreground tabular-nums",
                size === "lg" ? "text-sm px-3 py-1" : "text-xs px-2 py-0.5",
              )}
            >
              <RollingScore value={a} />
              <Tiebreak points={tiebreakA} />
              {"-"}
              <RollingScore value={b} />
              <Tiebreak points={tiebreakB} />
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}
