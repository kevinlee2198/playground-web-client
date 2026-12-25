"use client";

import { saveGameScore } from "@/app/[locale]/game/score-actions";
import type { GameDetailFragment } from "@/components/game/live/game-detail-client.generated";
import { getParticipantName } from "@/components/game/score/participant-utils";
import { PointsFields } from "@/components/game/scoreboard/points-fields";
import {
  draftOf,
  draftSchema,
  toSideScores,
  withNewSet,
} from "@/components/game/scoreboard/score-draft";
import { SetsFields } from "@/components/game/scoreboard/sets-fields";
import { TennisFields } from "@/components/game/scoreboard/tennis-fields";
import { Button } from "@/components/ui/button";
import type {
  GameMetadataFragment,
  GameParticipantFragment,
  SideScoreFragment,
} from "@/graphql/game.generated";
import type { useChange } from "@/hooks/use-change";
import { SportTypeConfig, type SportScoreSettings } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { useForm } from "@tanstack/react-form";
import { useTranslations } from "next-intl";

const START = 0;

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

function savedSetCount(score: SideScoreFragment | null): number {
  return score && "sets" in score ? score.sets.length : 0;
}

function setLimit(
  settings: SportScoreSettings,
  metadata: GameMetadataFragment,
  scores: (SideScoreFragment | null)[],
): number {
  if (settings.kind === "points") return 0;
  const bestOf = chosenBestOf(metadata) || settings.bestOf;
  return Math.max(bestOf, ...scores.map(savedSetCount));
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
  const hasSets = settings.kind !== "points";
  const unit = hasSets ? settings.unit : "set";
  const bestOf = setLimit(settings, game.metadata, [participantA.score, participantB.score]);
  const schema = draftSchema(settings, bestOf, t);

  const form = useForm({
    defaultValues: {
      draft: draftOf(settings, participantA.score, participantB.score, START),
    },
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
  });

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        form.handleSubmit();
      }}
      className="space-y-4"
    >
      <form.Field name="draft" validators={{ onSubmit: schema }}>
        {(field) => {
          const draft = field.state.value;
          const shared = {
            onChange: field.handleChange,
            nameA: getParticipantName(participantA, t),
            nameB: getParticipantName(participantB, t),
            disabled: isSaving,
            errors: field.state.meta.errors,
          };
          switch (draft.kind) {
            case "points":
              return <PointsFields value={draft} {...shared} />;
            case "sets":
              return <SetsFields value={draft} unit={unit} {...shared} />;
            case "tennis":
              return <TennisFields value={draft} unit={unit} {...shared} />;
          }
        }}
      </form.Field>

      <div className={cn("flex", hasSets ? "justify-between" : "justify-end")}>
        {hasSets ? (
          <Button
            type="button"
            variant="outline"
            onClick={() => form.setFieldValue("draft", (draft) => withNewSet(draft, START))}
            disabled={isSaving}
          >
            {t(unit === "game" ? "game.scoreboard.addGame" : "game.scoreboard.addSet")}
          </Button>
        ) : null}
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={isSaving}>
            {t("common.actions.cancel")}
          </Button>
          <Button type="submit" disabled={isSaving}>
            {isSaving ? t("common.pending.saving") : t("game.scoreboard.save")}
          </Button>
        </div>
      </div>
    </form>
  );
}
