"use client";

import { toast } from "@/components/ui/toast";
import { ChooseSideDialog } from "@/features/game-page/choose-side-dialog";
import { NoteDialog } from "@/features/game-page/note-dialog";
import {
  disputeGameResult,
  recordGameWithoutScore,
  reopenGameResult,
} from "@/features/game-page/score-actions";
import type { GameDetailFragment } from "@/features/game/game-detail.generated";
import { isScored } from "@/features/game/score/result-words";
import { sideName } from "@/features/game/score/side-name";
import { GameStatus } from "@/graphql/enums.generated";
import { useTranslations } from "next-intl";

export type ResultQuestion = "whoWon" | "objection" | "reopen";

interface ResultDialogsProps {
  game: GameDetailFragment;
  question: ResultQuestion | null;
  onClose: () => void;
  onDone: () => void;
  finalFocus: () => HTMLElement | null;
}

function unseenAnswer(
  game: GameDetailFragment,
  winnerSideId: string | null,
): "shownLater" | "nothingKept" | null {
  if (winnerSideId) return game.gameStatus === GameStatus.IN_PROGRESS ? "shownLater" : null;
  const isSeen =
    game.gameStatus === GameStatus.SCHEDULED || isScored(game) || game.result?.isStated;
  return isSeen ? null : "nothingKept";
}

export function ResultDialogs({
  game,
  question,
  onClose,
  onDone,
  finalFocus,
}: ResultDialogsProps) {
  const t = useTranslations();
  const gameId = game.id;
  const shared = { onOpenChange: onClose, onDone, finalFocus };
  const sharedNote = { ...shared, keep: t("common.actions.cancel") };

  return (
    <>
      <ChooseSideDialog
        open={question === "whoWon"}
        {...shared}
        title={t("game.result.whoWon.title")}
        choices={[
          ...game.sides.map((side) => ({
            label: sideName(side, game.participationType, t),
            winnerSideId: side.id,
          })),
          { label: t("game.result.whoWon.nobody"), winnerSideId: null },
        ]}
        act={(owner, winnerSideId) => recordGameWithoutScore(owner, { gameId, winnerSideId })}
        onDone={(winnerSideId) => {
          const unseen = unseenAnswer(game, winnerSideId);
          if (unseen) toast.add({ title: t(`game.result.whoWon.${unseen}`), type: "success" });
          onDone();
        }}
      />
      <NoteDialog
        open={question === "objection"}
        {...sharedNote}
        title={t("game.result.objection.title")}
        description={t("game.result.objection.description")}
        note={t("game.result.objection.note")}
        submit={t("game.result.justWrong")}
        submitting={t("common.pending.sending")}
        act={(owner, note) => disputeGameResult(owner, { gameId, note: note || undefined })}
      />
      <NoteDialog
        open={question === "reopen"}
        {...sharedNote}
        title={t("game.result.reopenQuestion.title")}
        description={t("game.result.reopenQuestion.description")}
        note={t("game.result.reopenQuestion.note")}
        isRequired
        submit={t("game.result.reopen")}
        submitting={t("game.result.reopening")}
        act={(owner, reason) => reopenGameResult(owner, { gameId, reason })}
      />
    </>
  );
}
