"use client";

import { LoadError } from "@/components/playground/load-error";
import { LoadMore } from "@/components/playground/load-more";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FormSelectField, FormTextField } from "@/components/ui/form-field";
import { LoadingStatus } from "@/components/ui/loading-status";
import { ScrollArea } from "@/components/ui/scroll-area";
import { TypographySmall } from "@/components/ui/typography";
import type { GameDetailFragment } from "@/features/game/game-detail.generated";
import { sideName } from "@/features/game/score/side-name";
import { addAthlete } from "@/features/game-page/participant-actions";
import type { GuestsQuery } from "@/features/game-page/reads/guests.generated";
import { readGuests } from "@/features/game-page/reads/read-guests";
import { ParticipationType } from "@/graphql/enums.generated";
import type { NewAthleteInput } from "@/graphql/inputs.generated";
import { useChange } from "@/hooks/use-change";
import { useFirstPage } from "@/hooks/use-first-page";
import { useNextPages } from "@/hooks/use-next-pages";
import { useRequestIds } from "@/hooks/use-request-ids";
import type { Translator } from "@/i18n/translator";
import { TYPED_NAME_MAX_LENGTH } from "@/lib/constants";
import { useForm } from "@tanstack/react-form";
import { UserPlus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useRef, useState } from "react";
import { z } from "zod";
import { participantsTitle } from "./participants-title";

const NO_TEAM = "";

function bringSchema(t: Translator) {
  return z.object({
    name: z
      .string()
      .trim()
      .min(1, t("common.errors.required"))
      .max(TYPED_NAME_MAX_LENGTH, t("common.errors.tooLong", { max: TYPED_NAME_MAX_LENGTH })),
    sideId: z.string(),
  });
}

interface BringSomebodyProps {
  game: GameDetailFragment;
  isOffered: boolean;
}

export function BringSomebody({ game, isOffered }: BringSomebodyProps) {
  const t = useTranslations("game.answers.bring");
  const change = useChange();
  const [isSending] = change;
  const [isOpen, setIsOpen] = useState(false);
  const openerRef = useRef<HTMLButtonElement>(null);

  return (
    <>
      {isOffered ? (
        <Button
          ref={openerRef}
          variant="ghost"
          onClick={() => setIsOpen(true)}
          className="min-h-11"
        >
          <UserPlus data-icon="inline-start" aria-hidden="true" />
          {t("title")}
        </Button>
      ) : null}
      <Dialog open={isOpen} onOpenChange={isSending ? undefined : setIsOpen}>
        <DialogContent finalFocus={() => openerRef.current ?? participantsTitle()}>
          <DialogHeader>
            <DialogTitle>{t("title")}</DialogTitle>
          </DialogHeader>
          <BringForm game={game} change={change} onBrought={() => setIsOpen(false)} />
        </DialogContent>
      </Dialog>
    </>
  );
}

interface BringFormProps {
  game: GameDetailFragment;
  change: ReturnType<typeof useChange>;
  onBrought: () => void;
}

function BringForm({ game, change: [isSending, send], onBrought }: BringFormProps) {
  const t = useTranslations();
  const { requestIdFor } = useRequestIds<NewAthleteInput>();
  const [isNameRefused, setIsNameRefused] = useState(false);

  const teams =
    game.participationType === ParticipationType.TEAM
      ? game.sides.map((side) => ({
          value: side.id,
          label: sideName(side, ParticipationType.TEAM, t),
        }))
      : [];

  function bring(athlete: NewAthleteInput): void {
    const requestId = requestIdFor(athlete);
    const sideId = form.state.values.sideId || undefined;
    setIsNameRefused(false);
    send((owner) => addAthlete(owner, { requestId, gameId: game.id, sideId, athlete }), {
      worked: onBrought,
      input: () => setIsNameRefused(true),
    });
  }

  const form = useForm({
    defaultValues: { name: "", sideId: NO_TEAM },
    validators: { onSubmit: bringSchema(t) },
    onSubmit: ({ value }) => bring({ guestName: value.name.trim() }),
  });

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        form.handleSubmit();
      }}
      className="space-y-4"
    >
      {teams.length > 0 ? (
        <form.Field name="sideId">
          {(field) => (
            <FormSelectField
              field={field}
              label={t("game.answers.bring.team")}
              disabled={isSending}
              options={[
                { value: NO_TEAM, label: t("game.answers.lists.withoutTeam") },
                ...teams,
              ]}
            />
          )}
        </form.Field>
      ) : null}

      <form.Field name="name">
        {(field) => (
          <FormTextField
            field={field}
            label={t("game.answers.bring.name")}
            required
            readOnly={isSending}
          />
        )}
      </form.Field>
      <div role="alert">
        {isNameRefused ? (
          <TypographySmall as="p" className="text-destructive">
            {t("game.answers.bring.checkName")}
          </TypographySmall>
        ) : null}
      </div>
      <div className="flex justify-end">
        <Button type="submit" disabled={isSending} focusableWhenDisabled>
          {t(isSending ? "common.pending.saving" : "game.answers.bring.submit")}
        </Button>
      </div>

      <GuestsBefore isSending={isSending} onPick={(guestId) => bring({ guestId })} />
    </form>
  );
}

interface GuestsBeforeProps {
  isSending: boolean;
  onPick: (guestId: string) => void;
}

function GuestsBefore(props: GuestsBeforeProps) {
  const t = useTranslations();
  const titleId = useId();
  const { firstPage, failure, isReadingAgain, readAgain } = useFirstPage((signal) =>
    readGuests({}, signal),
  );

  if (firstPage?.edges.length === 0) return null;

  return (
    <div className="space-y-2 border-t border-border pt-4">
      <TypographySmall as="h3" id={titleId}>
        {t("game.answers.bring.before")}
      </TypographySmall>
      <LoadingStatus loading={!firstPage && !failure} label={t("common.pending.loading")} />
      {failure ? (
        <LoadError
          headingId={titleId}
          onRetry={readAgain}
          isLoading={isReadingAgain}
          failure={failure}
          className="py-2"
        />
      ) : null}
      {firstPage ? <GuestPages firstPage={firstPage} titleId={titleId} {...props} /> : null}
    </div>
  );
}

function GuestPages({
  firstPage,
  titleId,
  isSending,
  onPick,
}: GuestsBeforeProps & { firstPage: GuestsQuery["me"]["guests"]; titleId: string }) {
  const t = useTranslations("game.answers.bring");
  const { edges, hasNextPage, isPending, failure, loadNextPage } = useNextPages(
    firstPage,
    (after) => readGuests({ after }),
  );

  return (
    <ScrollArea className="max-h-48">
      <ul aria-labelledby={titleId}>
        {edges.map(({ node }) => (
          <li key={node.id}>
            <Button
              type="button"
              variant="ghost"
              onClick={() => onPick(node.id)}
              disabled={isSending}
              focusableWhenDisabled
              aria-label={t("person", { name: node.displayName })}
              className="min-h-11 w-full justify-between"
            >
              <span className="truncate">{node.displayName}</span>
              <UserPlus aria-hidden="true" className="text-muted-foreground" />
            </Button>
          </li>
        ))}
      </ul>
      {hasNextPage ? (
        <LoadMore
          headingId={titleId}
          onLoadMore={loadNextPage}
          isLoading={isPending}
          failure={failure}
          className="pt-2"
        />
      ) : null}
    </ScrollArea>
  );
}
