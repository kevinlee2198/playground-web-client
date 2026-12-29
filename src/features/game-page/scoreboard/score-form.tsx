"use client";

import { saveGameScore } from "@/features/game-page/score-actions";
import type { GameDetailFragment } from "@/features/game/game-detail.generated";
import { getParticipantName } from "@/features/game/score/participant-utils";
import { PointsFields } from "@/features/game-page/scoreboard/points-fields";
import {
  draftOf,
  draftSchema,
  type ScoreDraft,
  toSideScores,
} from "@/features/game-page/scoreboard/score-draft";
import type { ScoreIssue } from "@/features/game-page/scoreboard/score-rows";
import { SetsFields } from "@/features/game-page/scoreboard/sets-fields";
import { TennisFields } from "@/features/game-page/scoreboard/tennis-fields";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field";
import { GameStatus } from "@/graphql/enums.generated";
import type { GameMetadataFragment, GameParticipantFragment } from "@/graphql/game.generated";
import type { useChange } from "@/hooks/use-change";
import { getSetUnit, SportTypeConfig, type SportScoreSettings } from "@/lib/constants";
import { rulesOf } from "@/features/game/game-rules";
import { useForm } from "@tanstack/react-form";
import { useTranslations } from "next-intl";
import { useRef } from "react";

const MAX_SETS = 25;

function setLimit(metadata: GameMetadataFragment, saved: ScoreDraft): number {
  if (saved.kind === "points") return 0;
  return Math.max(rulesOf(metadata).bestOf ?? MAX_SETS, saved.sets.length);
}

interface ScoreFormProps {
  game: GameDetailFragment;
  participantA: GameParticipantFragment;
  participantB: GameParticipantFragment;
  change: ReturnType<typeof useChange>;
  onClose: () => void;
}

export function ScoreForm({
  game,
  participantA,
  participantB,
  change: [isSaving, send],
  onClose,
}: ScoreFormProps) {
  const t = useTranslations();
  const settings: SportScoreSettings = SportTypeConfig[game.sportType].score;
  const unit = getSetUnit(game.sportType);
  const start = game.gameStatus === GameStatus.IN_PROGRESS ? 0 : null;
  const saved = draftOf(settings, participantA.score, participantB.score, start);
  const limit = setLimit(game.metadata, saved);
  const schema = draftSchema(settings, t);

  const formRef = useRef<HTMLFormElement>(null);
  const form = useForm({
    defaultValues: { draft: saved },
    onSubmit: ({ value }) => {
      const [scoreA, scoreB] = toSideScores(schema.parse(value.draft));
      const input = {
        gameId: game.id,
        sides: [
          { participantId: participantA.id, score: scoreA },
          { participantId: participantB.id, score: scoreB },
        ],
      };

      send((owner) => saveGameScore(owner, input), {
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
      });
    },
    onSubmitInvalid: () =>
      formRef.current?.querySelector<HTMLInputElement>("[aria-invalid=true]")?.focus(),
  });

  function renderFields(
    draft: ScoreDraft,
    onChange: (draft: ScoreDraft) => void,
    issues: ScoreIssue[],
  ) {
    const shared = {
      onChange,
      nameA: getParticipantName(participantA, t),
      nameB: getParticipantName(participantB, t),
      isSaving,
      issues,
    };
    const cards = { start, unit, limit };
    switch (draft.kind) {
      case "points":
        return <PointsFields value={draft} {...shared} />;
      case "sets":
        return <SetsFields value={draft} {...shared} {...cards} />;
      case "tennis":
        return <TennisFields value={draft} {...shared} {...cards} />;
      default:
        draft satisfies never;
    }
  }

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
      <form.Field name="draft" validators={{ onSubmit: schema }}>
        {(field) => {
          const issues = field.state.meta.errors.filter((issue) => issue !== undefined);
          return (
            <>
              {renderFields(
                field.state.value,
                field.handleChange,
                issues.filter(({ path }) => path !== undefined),
              )}
              <FieldError errors={issues.filter(({ path }) => path === undefined)} />
            </>
          );
        }}
      </form.Field>

      <div className="flex justify-end gap-2">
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
          {isSaving ? t("common.pending.saving") : t("game.scoreboard.save")}
        </Button>
      </div>
    </form>
  );
}
