"use client";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldSet } from "@/components/ui/field";
import type { GameDetailFragment, GameSideFragment } from "@/features/game/game-detail.generated";
import { sideName } from "@/features/game/score/side-name";
import { ParticipationType } from "@/graphql/enums.generated";
import type { LogGameAthleteInput, NewAthleteInput } from "@/graphql/inputs.generated";
import { useChange } from "@/hooks/use-change";
import { getFormatFromMetadata } from "@/lib/constants";
import { isFocusLost } from "@/lib/focused-control";
import { UserPlus } from "lucide-react";
import { useTranslations } from "next-intl";
import { type RefObject, useEffect, useRef, useState } from "react";
import { type ChosenPerson, placesOnSide } from "./form/played-game";
import { PlayerPicker } from "./form/side-people-field";
import { participantsTitle } from "./participants-title";
import { useAddAthlete } from "./use-add-athlete";

const SIDES_IN_SINGLES = 2;

function newAthleteOf(athlete: LogGameAthleteInput): NewAthleteInput {
  return athlete.newGuestName === undefined ? athlete : { guestName: athlete.newGuestName };
}

interface AddSomebodyProps {
  game: GameDetailFragment;
  team?: GameSideFragment;
  viewerId: string;
}

export function AddSomebody({ game, team, viewerId }: AddSomebodyProps) {
  const t = useTranslations();
  const [isSending, send] = useChange();
  const addAthlete = useAddAthlete(send);
  const [isOpen, setIsOpen] = useState(false);
  const [refusals, setRefusals] = useState(0);
  const openerRef = useRef<HTMLButtonElement>(null);
  const boxRef = useRef<HTMLInputElement>(null);

  const hasRoom = team
    ? team.athletes.length < placesOnSide(getFormatFromMetadata(game.metadata) ?? undefined)
    : game.sides.length < SIDES_IN_SINGLES;
  const isOffered = game.recording !== null && game.canAddParticipants && hasRoom;
  const title = team
    ? t("game.participants.addSomebodyTo", {
        teamName: sideName(team, ParticipationType.TEAM, t),
      })
    : t("game.participants.addSomebody");

  if (isOpen && !isOffered) setIsOpen(false);

  useEffect(() => {
    if (isOpen && !isSending && isFocusLost()) boxRef.current?.focus();
  }, [isOpen, isSending, refusals]);

  function add({ athlete }: ChosenPerson): void {
    addAthlete(
      { gameId: game.id, sideId: team?.id, athlete: newAthleteOf(athlete) },
      () => setIsOpen(false),
      () => setRefusals((count) => count + 1),
    );
  }

  return (
    <>
      {isOffered ? (
        <Button
          ref={openerRef}
          variant="ghost"
          onClick={() => setIsOpen(true)}
          aria-label={title}
          className="min-h-11"
        >
          <UserPlus data-icon="inline-start" aria-hidden="true" />
          {t("game.participants.addSomebody")}
        </Button>
      ) : null}
      <Dialog open={isOpen} onOpenChange={isSending ? undefined : setIsOpen}>
        <DialogContent finalFocus={() => openerRef.current ?? participantsTitle()}>
          <DialogHeader>
            <DialogTitle className="pr-8 leading-normal">{title}</DialogTitle>
          </DialogHeader>
          <FieldSet disabled={isSending} className="min-w-0">
            <OnePersonField
              boxRef={boxRef}
              game={game}
              viewerId={viewerId}
              refusals={refusals}
              onChoose={add}
            />
          </FieldSet>
        </DialogContent>
      </Dialog>
    </>
  );
}

interface OnePersonFieldProps {
  boxRef: RefObject<HTMLInputElement | null>;
  game: GameDetailFragment;
  viewerId: string;
  refusals: number;
  onChoose: (person: ChosenPerson) => void;
}

function OnePersonField({ boxRef, game, viewerId, refusals, onChoose }: OnePersonFieldProps) {
  const t = useTranslations("common.labels");
  const [text, setText] = useState("");
  const idsInGame = new Set(
    game.sides.flatMap(({ athletes }) => athletes.flatMap(({ person }) => person.user?.id ?? [])),
  );

  return (
    <Field>
      <PlayerPicker
        boxRef={boxRef}
        text={text}
        onTextChange={setText}
        chosenIds={idsInGame}
        viewer={{ id: viewerId, name: t("you"), athlete: { userId: viewerId } }}
        group={game.group}
        refusals={refusals}
        onChoose={onChoose}
      />
    </Field>
  );
}
