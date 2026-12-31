import { Button } from "@/components/ui/button";
import { TypographyP } from "@/components/ui/typography";
import { useIsComing } from "@/features/game/answers/answerable-game";
import type { GameDetailFragment } from "@/features/game/game-detail.generated";
import { GameAnswer } from "@/graphql/enums.generated";
import { cn } from "@/lib/utils";
import { useTranslations } from "next-intl";
import type { MouseEventHandler } from "react";

interface StillRunsGameProps {
  game: GameDetailFragment;
  isSaving: boolean;
  onCancelGame: MouseEventHandler<HTMLButtonElement>;
  onManageEditors: MouseEventHandler<HTMLButtonElement>;
}

export function StillRunsGame({
  game,
  isSaving,
  onCancelGame,
  onManageEditors,
}: StillRunsGameProps) {
  const t = useTranslations();
  const isComing = useIsComing(game);
  const isShown =
    isComing &&
    game.viewerAthlete?.answer === GameAnswer.OUT &&
    (game.canCancel || game.canManageEditors);

  return (
    <div className={cn(isShown && "mt-4 flex flex-wrap items-center gap-x-4 gap-y-2")}>
      <div role="status">
        {isShown ? <TypographyP>{t("game.answers.stillRunsGame")}</TypographyP> : null}
      </div>
      {isShown ? (
        <div className="flex flex-wrap gap-2">
          {game.canCancel ? (
            <Button
              variant="outline"
              onClick={onCancelGame}
              disabled={isSaving}
              className="min-h-11 px-4"
            >
              {t("game.actions.cancel")}
            </Button>
          ) : null}
          {game.canManageEditors ? (
            <Button
              variant="outline"
              onClick={onManageEditors}
              disabled={isSaving}
              className="min-h-11 px-4"
            >
              {t("game.editors.title")}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
