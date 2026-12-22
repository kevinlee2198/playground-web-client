"use client";

import { saveFootballSpecialTeamsStats } from "@/app/[locale]/game/football-stats-actions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FieldGroup } from "@/components/ui/field";
import { FormTextField } from "@/components/ui/form-field";
import type { FootballSpecialTeamsStatsRowFragment } from "@/lib/stats/football.generated";
import type { UserStatsRow } from "@/lib/types/stats/base";
import type { SaveFootballSpecialTeamsStatsInput } from "@/lib/types/stats/football";
import { nullToUndefined, undefinedToNull } from "@/lib/utils";
import { useForm } from "@tanstack/react-form";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { toast } from "@/components/ui/toast";

const STAT_FIELDS = [
  "fieldGoalsMade",
  "fieldGoalsAttempted",
  "longestFieldGoal",
  "extraPointsMade",
  "extraPointsAttempted",
  "punts",
  "puntYards",
  "longestPunt",
  "puntReturns",
  "puntReturnYards",
  "puntReturnTouchdowns",
  "kickReturns",
  "kickReturnYards",
  "kickReturnTouchdowns",
] as const;

type StatField = (typeof STAT_FIELDS)[number];

const KICKING_FIELDS = [
  "fieldGoalsMade",
  "fieldGoalsAttempted",
  "longestFieldGoal",
  "extraPointsMade",
  "extraPointsAttempted",
] as const satisfies readonly StatField[];

const PUNTING_FIELDS = [
  "punts",
  "puntYards",
  "longestPunt",
] as const satisfies readonly StatField[];

const RETURNS_FIELDS = [
  "puntReturns",
  "puntReturnYards",
  "puntReturnTouchdowns",
  "kickReturns",
  "kickReturnYards",
  "kickReturnTouchdowns",
] as const satisfies readonly StatField[];

interface FootballSpecialTeamsStatsFormProps {
  gameId: string;
  initialData: UserStatsRow<FootballSpecialTeamsStatsRowFragment>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function buildDefaultValues(
  data: FootballSpecialTeamsStatsRowFragment,
): Record<StatField, number | undefined> {
  const result = {} as Record<StatField, number | undefined>;
  for (const field of STAT_FIELDS) {
    result[field] = nullToUndefined(data[field]);
  }
  return result;
}

function buildInput(
  value: Record<StatField, number | undefined>,
  userId: string,
  gameId: string,
): SaveFootballSpecialTeamsStatsInput {
  const input: SaveFootballSpecialTeamsStatsInput = { userId, gameId };
  for (const field of STAT_FIELDS) {
    input[field] = undefinedToNull(value[field]);
  }
  return input;
}

export function FootballSpecialTeamsStatsForm({
  gameId,
  initialData,
  open,
  onOpenChange,
}: FootballSpecialTeamsStatsFormProps) {
  const t = useTranslations();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const form = useForm({
    defaultValues: buildDefaultValues(initialData),
    onSubmit: async ({ value }) => {
      setError(null);

      startTransition(async () => {
        const input = buildInput(value, initialData.user.id, gameId);
        const result = await saveFootballSpecialTeamsStats(input);

        if (result.success) {
          toast.add({ title: t("game.success.statsSaved"), type: "success" });
          onOpenChange(false);
        } else {
          setError(result.message || t("game.errors.statsError"));
          toast.add({ title: result.message || t("game.errors.statsError"), type: "error" });
        }
      });
    },
  });

  const userName = initialData.user.displayName;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {t("game.stats.editStats")} - {userName}
          </DialogTitle>
        </DialogHeader>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            form.handleSubmit();
          }}
          className="space-y-4"
        >
          <div className="space-y-4">
            <h4 className="text-sm font-semibold">
              {t("game.stats.football.sections.kicking")}
            </h4>
            <FieldGroup className="sm:grid sm:grid-cols-2">
              {KICKING_FIELDS.map((field) => (
                <form.Field key={field} name={field}>
                  {(fieldApi) => (
                    <FormTextField
                      field={fieldApi}
                      label={t(
                        `game.stats.football.specialTeams.${field}`,
                      )}
                      type="number"
                      disabled={isPending}
                      placeholder="0"
                    />
                  )}
                </form.Field>
              ))}
            </FieldGroup>
          </div>

          <div className="space-y-4">
            <h4 className="text-sm font-semibold">
              {t("game.stats.football.sections.punting")}
            </h4>
            <FieldGroup className="sm:grid sm:grid-cols-2">
              {PUNTING_FIELDS.map((field) => (
                <form.Field key={field} name={field}>
                  {(fieldApi) => (
                    <FormTextField
                      field={fieldApi}
                      label={t(
                        `game.stats.football.specialTeams.${field}`,
                      )}
                      type="number"
                      disabled={isPending}
                      placeholder="0"
                    />
                  )}
                </form.Field>
              ))}
            </FieldGroup>
          </div>

          <div className="space-y-4">
            <h4 className="text-sm font-semibold">
              {t("game.stats.football.sections.returns")}
            </h4>
            <FieldGroup className="sm:grid sm:grid-cols-2">
              {RETURNS_FIELDS.map((field) => (
                <form.Field key={field} name={field}>
                  {(fieldApi) => (
                    <FormTextField
                      field={fieldApi}
                      label={t(
                        `game.stats.football.specialTeams.${field}`,
                      )}
                      type="number"
                      disabled={isPending}
                      placeholder="0"
                    />
                  )}
                </form.Field>
              ))}
            </FieldGroup>
          </div>

          {error && (
            <div className="rounded-md border border-destructive bg-destructive/10 p-3">
              <p className="text-sm text-destructive">{error}</p>
            </div>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isPending}
            >
              {t("actions.cancel")}
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending ? t("game.actions.saving") : t("actions.save")}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
