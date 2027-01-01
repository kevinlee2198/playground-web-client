"use client";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Field, FieldSet } from "@/components/ui/field";
import type { GameDetailFragment, GameSideFragment } from "@/features/game/game-detail.generated";
import { sideName } from "@/features/game/score/side-name";
import { ParticipationType } from "@/graphql/enums.generated";
import type { LogGameAthleteInput, NewAthleteInput } from "@/graphql/inputs.generated";
import { useChange } from "@/hooks/use-change";
import { getFormatFromMetadata } from "@/lib/constants";
import { isFocusLost } from "@/lib/focused-control";
import { cn } from "@/lib/utils";
import { UserPlus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { type ChosenPerson, placesOnSide } from "./form/played-game";
import { PlayerPicker } from "./form/player-picker";
import { participantsTitle } from "./participants-title";
import { useAddAthlete } from "./use-add-athlete";

const SIDES_IN_SINGLES = 2;

function newAthleteOf(athlete: LogGameAthleteInput): NewAthleteInput {
  return athlete.newGuestName === undefined ? athlete : { guestName: athlete.newGuestName };
}

interface AddSomebodyProps {
  game: GameDetailFragment;
  side?: GameSideFragment;
  viewerId: string;
  className?: string;
}

export function AddSomebody({ game, side, viewerId, className }: AddSomebodyProps) {
  const t = useTranslations();
  const [isSending, send] = useChange();
  const addAthlete = useAddAthlete(send);
  const [isOpen, setIsOpen] = useState(false);
  const [text, setText] = useState("");
  const [refusals, setRefusals] = useState(0);
  const openerRef = useRef<HTMLButtonElement>(null);
  const boxRef = useRef<HTMLInputElement>(null);

  const isTeamGame = game.participationType === ParticipationType.TEAM;
  const places = isTeamGame
    ? placesOnSide(getFormatFromMetadata(game.metadata) ?? undefined)
    : 1;
  const hasRoom = side
    ? side.athletes.length < places
    : game.sides.length < SIDES_IN_SINGLES;
  const isOffered = game.recording !== null && game.canAddParticipants && hasRoom;
  const title = side
    ? t("game.participants.addSomebodyTo", {
        teamName: isTeamGame
          ? sideName(side, ParticipationType.TEAM, t)
          : t("game.played.side", { number: game.sides.indexOf(side) + 1 }),
      })
    : t("game.participants.addSomebody");
  const idsInGame = new Set(
    game.sides.flatMap(({ athletes }) => athletes.flatMap(({ person }) => person.user?.id ?? [])),
  );

  if (isOpen && !isOffered) setIsOpen(false);

  useEffect(() => {
    if (refusals > 0 && isFocusLost()) boxRef.current?.focus();
  }, [refusals]);

  function changeOpen(willOpen: boolean): void {
    if (willOpen) setText("");
    setIsOpen(willOpen);
  }

  function add({ athlete }: ChosenPerson): void {
    addAthlete(
      { gameId: game.id, sideId: side?.id, athlete: newAthleteOf(athlete) },
      () => setIsOpen(false),
      () => setRefusals((count) => count + 1),
    );
  }

  return (
    <Dialog open={isOpen} onOpenChange={isSending ? undefined : changeOpen}>
      {isOffered ? (
        <DialogTrigger
          ref={openerRef}
          render={
            <Button
              variant="ghost"
              aria-label={title}
              className={cn("min-h-11", className)}
            />
          }
        >
          <UserPlus data-icon="inline-start" aria-hidden="true" />
          {t("game.participants.addSomebody")}
        </DialogTrigger>
      ) : null}
      <DialogContent finalFocus={() => openerRef.current ?? participantsTitle()}>
        <DialogHeader>
          <DialogTitle className="pr-8 leading-normal">{title}</DialogTitle>
        </DialogHeader>
        <FieldSet disabled={isSending} className="min-w-0">
          <Field>
            <PlayerPicker
              boxRef={boxRef}
              text={text}
              onTextChange={setText}
              chosenIds={idsInGame}
              viewer={{
                id: viewerId,
                name: t("common.labels.you"),
                athlete: { userId: viewerId },
              }}
              group={game.group}
              refusals={refusals}
              onChoose={add}
            />
          </Field>
        </FieldSet>
      </DialogContent>
    </Dialog>
  );
}
