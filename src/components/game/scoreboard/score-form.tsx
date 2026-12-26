"use client";

import { saveGameScore } from "@/app/[locale]/game/score-actions";
import type { GameDetailFragment } from "@/components/game/live/game-detail-client.generated";
import { getParticipantName } from "@/components/game/score/participant-utils";
import { PointsFields } from "@/components/game/scoreboard/points-fields";
import {
  draftOf,
  draftSchema,
  type ScoreDraft,
  toSideScores,
} from "@/components/game/scoreboard/score-draft";
import type { ScoreIssue } from "@/components/game/scoreboard/score-rows";
import { SetsFields } from "@/components/game/scoreboard/sets-fields";
import { TennisFields } from "@/components/game/scoreboard/tennis-fields";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field";
import { GameStatus } from "@/graphql/enums.generated";
import type { GameMetadataFragment, GameParticipantFragment } from "@/graphql/game.generated";
import type { useChange } from "@/hooks/use-change";
import { SportTypeConfig, type SportScoreSettings } from "@/lib/constants";
import { useForm } from "@tanstack/react-form";
import { useTranslations } from "next-intl";
import { useRef } from "react";

const MAX_SETS = 25;

function chosenBestOf(metadata: GameMetadataFragment): number | null {
  switch (metadata.__typename) {
    case "TennisGameMetadata":
      return metadata.tennisBestOf;
    case "PickleballGameMetadata":
      return metadata.pickleballBestOf;
    case "VolleyballGameMetadata":
      return metadata.volleyballBestOf;
    default:
      return null;
  }
}

function setLimit(metadata: GameMetadataFragment, saved: ScoreDraft): number {
  if (saved.kind === "points") return 0;
  return Math.max(chosenBestOf(metadata) || MAX_SETS, saved.sets.length);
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
  const unit = settings.kind === "points" ? "set" : settings.unit;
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
