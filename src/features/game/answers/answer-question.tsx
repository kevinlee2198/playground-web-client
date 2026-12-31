import { TypographyLarge } from "@/components/ui/typography";
import { useTranslations } from "next-intl";
import type { ElementType } from "react";
import { isLeagueGame, unansweredInviter } from "./answerable-game";
import type { AnswerableGameFragment } from "./answerable-game.generated";

interface AnswerQuestionProps {
  game: AnswerableGameFragment;
  as?: ElementType;
}

export function AnswerQuestion({ game, as = "p" }: AnswerQuestionProps) {
  const t = useTranslations("game.answers");
  const isOnATeam = isLeagueGame(game) && game.viewerAthlete !== null;
  const inviterName = unansweredInviter(game)?.name;

  function question() {
    if (inviterName) return t("invitationQuestion", { name: inviterName });
    return t(isOnATeam ? "teamQuestion" : "question");
  }

  return (
    <TypographyLarge as={as} className="font-heading text-base text-pretty wrap-anywhere">
      {question()}
    </TypographyLarge>
  );
}
