"use client";

import { reportGameResult, saveGameScore } from "@/features/game-page/score-actions";
import type { GameDetailFragment, GameSideFragment } from "@/features/game/game-detail.generated";
import { sideName } from "@/features/game/score/side-name";
import { totalOf } from "@/features/game/score/side-scores";
import {
  draftOf,
  draftSchema,
  MAX_SETS,
  type ScoreDraft,
  toSideScores,
  totalsDraftOf,
} from "@/features/game-page/scoreboard/score-draft";
import {
  draftSettings,
  isObjecting,
  isSentAsTotals,
} from "@/features/game-page/scoreboard/score-entry";
import { ScoreFields } from "@/features/game-page/scoreboard/score-fields";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field";
import { TypographyMuted } from "@/components/ui/typography";
import { GameStatus } from "@/graphql/enums.generated";
import type { GameMetadataFragment } from "@/graphql/game.generated";
import type { useChange } from "@/hooks/use-change";
import { getSetUnit, SportTypeConfig } from "@/lib/constants";
import { rulesOf } from "@/features/game/game-rules";
import { useForm } from "@tanstack/react-form";
import { useTranslations } from "next-intl";
import { type MouseEventHandler, useRef } from "react";

function setLimit(metadata: GameMetadataFragment, saved: ScoreDraft): number {
  if (saved.kind === "points") return 0;
  return Math.max(rulesOf(metadata).bestOf ?? MAX_SETS, saved.sets.length);
}

interface ScoreFormProps {
  game: GameDetailFragment;
  sideA: GameSideFragment;
  sideB: GameSideFragment;
  change: ReturnType<typeof useChange>;
  onClose: () => void;
  onNobodyCounted?: MouseEventHandler<HTMLElement>;
  onJustWrong?: MouseEventHandler<HTMLElement>;
}

export function ScoreForm({
  game,
  sideA,
  sideB,
  change: [isSaving, send],
  onClose,
  onNobodyCounted,
  onJustWrong,
}: ScoreFormProps) {
  const t = useTranslations();
  const settings = draftSettings(game);
  const sendsTotals = isSentAsTotals(game);
  const waitsForOthers = sendsTotals && !game.canSettleResult;
  const countsSets = sendsTotals && SportTypeConfig[game.sportType].score.kind !== "points";
  const isLive = game.gameStatus === GameStatus.IN_PROGRESS;
  const start = isLive ? 0 : null;
  const nameA = sideName(sideA, game.participationType, t);
  const nameB = sideName(sideB, game.participationType, t);

  const objects = isObjecting(game);
  const sender = game.result?.waiting?.sentBy.id === sideB.id ? nameB : nameA;

  function savedDraft(): ScoreDraft {
    if (!sendsTotals) return draftOf(settings, sideA.score, sideB.score, start);
    return objects ? totalsDraftOf(null, null) : totalsDraftOf(sideA.score, sideB.score);
  }
  const saved = savedDraft();
  const limit = setLimit(game.metadata, saved);
  const schema = draftSchema(settings, t, countsSets ? MAX_SETS : undefined);

  const formRef = useRef<HTMLFormElement>(null);
  const form = useForm({
    defaultValues: { draft: saved },
    onSubmit: ({ value }) => {
      const draft = schema.parse(value.draft);
      const handlers = {
        worked: onClose,
        readAgain: onClose,
        input: () =>
          form.setFieldMeta("draft", (meta) => ({
            ...meta,
            errorMap: {
              ...meta.errorMap,
              onSubmit: [{ message: t("game.scoreboard.checkScore") }],
            },
          })),
      };

      if (sendsTotals && draft.kind === "points") {
        const totals = [
          { sideId: sideA.id, total: draft.a },
          { sideId: sideB.id, total: draft.b },
        ];
        send((owner) => reportGameResult(owner, { gameId: game.id, totals }), handlers);
        return;
      }

      const [scoreA, scoreB] = toSideScores(draft);
      const input = {
        gameId: game.id,
        sides: [
          { sideId: sideA.id, score: scoreA },
          { sideId: sideB.id, score: scoreB },
        ],
      };
      send((owner) => saveGameScore(owner, input), handlers);
    },
    onSubmitInvalid: () =>
      formRef.current?.querySelector<HTMLInputElement>("[aria-invalid=true]")?.focus(),
  });

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        form.handleSubmit();
      }}
      className="flex w-md max-w-full flex-col gap-4 max-lg:[&_:is(input,button)]:scroll-mb-[calc(8.5rem+env(safe-area-inset-bottom))]"
    >
      {objects ? (
        <TypographyMuted className="tabular-nums">
          {t("game.result.nothingSent", {
            sender,
            score: `${totalOf(sideA.score)}–${totalOf(sideB.score)}`,
          })}
        </TypographyMuted>
      ) : null}
      {countsSets ? (
        <TypographyMuted>
          {t("game.scoreboard.won", { unit: getSetUnit(game.sportType) })}
        </TypographyMuted>
      ) : null}

      <form.Field name="draft" validators={{ onSubmit: schema }}>
        {(field) => {
          const issues = field.state.meta.errors.filter((issue) => issue !== undefined);
          return (
            <>
              <ScoreFields
                sport={game.sportType}
                draft={field.state.value}
                onChange={field.handleChange}
                nameA={nameA}
                nameB={nameB}
                start={start}
                limit={limit}
                isSaving={isSaving}
                issues={issues.filter(({ path }) => path !== undefined)}
              />
              <FieldError errors={issues.filter(({ path }) => path === undefined)} />
            </>
          );
        }}
      </form.Field>

      {sendsTotals && isLive ? (
        <TypographyMuted>{t("game.scoreboard.sendingEnds")}</TypographyMuted>
      ) : null}

      <div className="flex flex-wrap justify-end gap-2">
        {onNobodyCounted ? (
          <Button
            type="button"
            variant="ghost"
            className="mr-auto min-h-11"
            onClick={onNobodyCounted}
            disabled={isSaving}
          >
            {t("game.result.nobodyCounted")}
          </Button>
        ) : null}
        {onJustWrong ? (
          <Button
            type="button"
            variant="ghost"
            className="mr-auto min-h-11"
            onClick={onJustWrong}
            disabled={isSaving}
          >
            {t("game.result.justWrong")}
          </Button>
        ) : null}
        <Button
          type="button"
          variant="outline"
          className="min-h-11"
          onClick={onClose}
          disabled={isSaving}
        >
          {t("common.actions.cancel")}
        </Button>
        <Button type="submit" className="min-h-11" disabled={isSaving} focusableWhenDisabled>
          {waitsForOthers
            ? t(isSaving ? "common.pending.sending" : "game.scoreboard.send")
            : t(isSaving ? "common.pending.saving" : "game.scoreboard.save")}
        </Button>
      </div>
    </form>
  );
}
