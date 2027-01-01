import { resultSentence } from "@/features/game/score/result-words";
import type { GameResultFragment } from "@/features/game/score/game-result.generated";
import { TypographySmall } from "@/components/ui/typography";
import { cn } from "@/lib/utils";
import { useTranslations } from "next-intl";

interface ResultSentenceProps<TSide extends { id: string }> {
  game: GameResultFragment & { sides: TSide[] };
  nameOf: (side: TSide) => string;
  className?: string;
}

export function ResultSentence<TSide extends { id: string }>({
  game: { result, winnerSide, sides },
  nameOf,
  className,
}: ResultSentenceProps<TSide>) {
  const t = useTranslations();
  const winner = sides.find(({ id }) => id === winnerSide?.id);
  const sentence = resultSentence(result, winner ? nameOf(winner) : null, t);
  if (!sentence) return null;
  return (
    <TypographySmall as="p" className={cn("leading-snug wrap-anywhere", className)}>
      {sentence}
    </TypographySmall>
  );
}
