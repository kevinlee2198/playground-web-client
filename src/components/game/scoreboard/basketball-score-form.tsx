"use client";

import { updateParticipantScores } from "@/app/[locale]/game/participant-actions";
import { Button } from "@/components/ui/button";
import { FormTextField } from "@/components/ui/form-field";
import { SportType } from "@/graphql/enums.generated";
import type { GameParticipantFragment } from "@/graphql/game.generated";
import type { useChange } from "@/hooks/use-change";
import type { UpdateParticipantScoreEntry } from "@/lib/types/game";
import { useForm } from "@tanstack/react-form";
import { useTranslations } from "next-intl";
import { toast } from "@/components/ui/toast";
import { z } from "zod";

interface BasketballScoreFormProps {
  change: ReturnType<typeof useChange>;
  sportType: typeof SportType.BASKETBALL;
  participantA: GameParticipantFragment;
  participantB: GameParticipantFragment;
  nameA: string;
  nameB: string;
  onSuccess: () => void;
  onCancel: () => void;
}

const basketballScoreSchema = z.object({
  scoreA: z
    .number()
    .int("Must be a whole number")
    .min(0, "Must be non-negative"),
  scoreB: z
    .number()
    .int("Must be a whole number")
    .min(0, "Must be non-negative"),
});

function extractScore(participant: GameParticipantFragment): number {
  const metadata = participant.metadata;
  if (metadata?.__typename === "BasketballParticipantMetadata") {
    return metadata.score;
  }
  return 0;
}

export function BasketballScoreForm({
  change: [isPending, send],
  participantA,
  participantB,
  nameA,
  nameB,
  onSuccess,
  onCancel,
}: BasketballScoreFormProps) {
  const t = useTranslations();

  const form = useForm({
    defaultValues: {
      scoreA: extractScore(participantA),
      scoreB: extractScore(participantB),
    },
    validators: {
      onBlur: ({ value }) => {
        const result = basketballScoreSchema.safeParse(value);
        if (result.success) return undefined;
        return result.error.issues.map((issue) => ({
          message: issue.message,
          path: issue.path,
        }));
      },
      onSubmit: ({ value }) => {
        const result = basketballScoreSchema.safeParse(value);
        if (result.success) return undefined;
        return result.error.issues.map((issue) => ({
          message: issue.message,
          path: issue.path,
        }));
      },
    },
    onSubmit: async ({ value }) => {
      const isTeam = participantA.__typename === "TeamInstance";
      const entries: UpdateParticipantScoreEntry[] = [
        {
          id: participantA.id,
          isTeam,
          metadata: { basketball: { score: value.scoreA } },
        },
        {
          id: participantB.id,
          isTeam,
          metadata: { basketball: { score: value.scoreB } },
        },
      ];

      send((owner) => updateParticipantScores(owner, entries), {
        worked: onSuccess,
        input: () => toast.add({ title: t("common.outcomes.failed"), type: "error" }),
      });
    },
  });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        form.handleSubmit();
      }}
      className="space-y-4"
    >
      <div className="flex items-center gap-4">
        <div className="flex-1">
          <form.Field name="scoreA">
            {(field) => (
              <FormTextField
                field={field}
                label={nameA}
                type="number"
                disabled={isPending}
                placeholder="0"
              />
            )}
          </form.Field>
        </div>
        <div className="flex-1">
          <form.Field name="scoreB">
            {(field) => (
              <FormTextField
                field={field}
                label={nameB}
                type="number"
                disabled={isPending}
                placeholder="0"
              />
            )}
          </form.Field>
        </div>
      </div>

      <div className="flex justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          onClick={onCancel}
          disabled={isPending}
        >
          {t("common.actions.cancel")}
        </Button>
        <Button type="submit" disabled={isPending}>
          {isPending ? t("common.pending.saving") : t("game.scoreboard.save")}
        </Button>
      </div>
    </form>
  );
}
