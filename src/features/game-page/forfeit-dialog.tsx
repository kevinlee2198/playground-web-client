"use client";

import { ChooseSideDialog } from "@/features/game-page/choose-side-dialog";
import { forfeitGame } from "@/features/game-page/score-actions";
import type { GameDetailFragment } from "@/features/game/game-detail.generated";
import { sideName } from "@/features/game/score/side-name";
import { useTranslations } from "next-intl";

interface ForfeitDialogProps {
  game: GameDetailFragment;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  finalFocus?: () => HTMLElement | null;
}

export function ForfeitDialog({ game, open, onOpenChange, finalFocus }: ForfeitDialogProps) {
  const t = useTranslations();
  const [sideA, sideB] = game.sides;

  return (
    <ChooseSideDialog
      open={open}
      onOpenChange={onOpenChange}
      finalFocus={finalFocus}
      title={t("game.result.forfeitQuestion.title")}
      description={t("game.result.forfeitQuestion.description")}
      choices={[
        { label: sideName(sideA, game.participationType, t), winnerSideId: sideB.id },
        { label: sideName(sideB, game.participationType, t), winnerSideId: sideA.id },
        { label: t("game.result.forfeitQuestion.both"), winnerSideId: null },
      ]}
      act={(owner, winnerSideId) => forfeitGame(owner, { gameId: game.id, winnerSideId })}
      onDone={() => onOpenChange(false)}
    />
  );
}
