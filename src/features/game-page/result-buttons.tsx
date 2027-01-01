"use client";

import { gameStatusElement } from "@/features/game-page/game-status";
import { confirmGameResult, withdrawGameResult } from "@/features/game-page/score-actions";
import { canEnterScore, scoreButton } from "@/features/game-page/scoreboard/score-entry";
import type { GameDetailFragment } from "@/features/game/game-detail.generated";
import { totalOf } from "@/features/game/score/side-scores";
import { Button } from "@/components/ui/button";
import { useChange } from "@/hooks/use-change";
import { isFocusLost } from "@/lib/focused-control";
import { useTranslations } from "next-intl";
import { type MouseEventHandler, type RefObject, useEffect, useRef } from "react";

interface ResultButtonsProps {
  game: GameDetailFragment;
  editButtonRef: RefObject<HTMLButtonElement | null>;
  onEdit: () => void;
  onReopen: MouseEventHandler<HTMLElement>;
}

export function ResultButtons({ game, editButtonRef, onEdit, onReopen }: ResultButtonsProps) {
  const t = useTranslations();
  const [isConfirming, sendConfirm] = useChange();
  const [isTakingBack, sendTakeBack] = useChange();

  const isButtonFocusedRef = useRef(false);
  useEffect(() => {
    if (!isButtonFocusedRef.current || !isFocusLost()) return;
    isButtonFocusedRef.current = false;
    gameStatusElement()?.focus();
  });

  function handleConfirm() {
    const totals = game.sides.flatMap(({ id, score }) => {
      const total = totalOf(score);
      return total === null ? [] : [{ sideId: id, total }];
    });
    sendConfirm((owner) => confirmGameResult(owner, { gameId: game.id, totals }));
  }

  function handleTakeBack() {
    sendTakeBack((owner) => withdrawGameResult(owner, game.id));
  }

  const { canConfirmResult, canWithdrawResult, canReopenResult } = game;
  const canEdit = canEnterScore(game);
  if (!canEdit && !canConfirmResult && !canWithdrawResult && !canReopenResult) return null;

  const { text, isNew } = scoreButton(game, t);
  const shared = {
    className: "min-h-11",
    disabled: isConfirming || isTakingBack,
    focusableWhenDisabled: true,
  };

  return (
    <div
      className="flex flex-wrap items-center justify-center gap-2"
      onFocus={() => (isButtonFocusedRef.current = true)}
      onBlur={() => (isButtonFocusedRef.current = false)}
    >
      {canConfirmResult ? (
        <Button {...shared} onClick={handleConfirm}>
          {t(isConfirming ? "game.result.confirming" : "game.result.confirm")}
        </Button>
      ) : null}
      {canEdit ? (
        <Button
          {...shared}
          ref={editButtonRef}
          variant={isNew ? "default" : "outline"}
          onClick={onEdit}
        >
          {text}
        </Button>
      ) : null}
      {canWithdrawResult ? (
        <Button {...shared} variant="outline" onClick={handleTakeBack}>
          {t(isTakingBack ? "game.result.takingBack" : "game.result.takeBack")}
        </Button>
      ) : null}
      {canReopenResult ? (
        <Button {...shared} variant="outline" onClick={onReopen}>
          {t("game.result.reopen")}
        </Button>
      ) : null}
    </div>
  );
}
