"use client";

import { Button } from "@/components/ui/button";
import { Field, FieldError } from "@/components/ui/field";
import { TypographySmall } from "@/components/ui/typography";
import type { GroupToAddToFragment } from "@/features/game-page/reads/groups-to-add-to.generated";
import { useFocusAfterRow } from "@/hooks/use-focus-after-row";
import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { ChosenPerson } from "./played-game";
import { PlayerPicker } from "./player-picker";

interface SidePeopleFieldProps {
  headingId: string;
  people: ChosenPerson[];
  onChange: (people: ChosenPerson[]) => void;
  text: string;
  onTextChange: (text: string) => void;
  places: number;
  chosenIds: ReadonlySet<string>;
  viewer: ChosenPerson;
  group: GroupToAddToFragment | null;
  refusals: number;
  complaint: string | null;
}

export function SidePeopleField({
  headingId,
  people,
  onChange,
  text,
  onTextChange,
  places,
  chosenIds,
  viewer,
  group,
  refusals,
  complaint,
}: SidePeopleFieldProps) {
  const t = useTranslations();
  const errorId = `${useId()}-error`;
  const boxRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const [justAdded, setJustAdded] = useState<ChosenPerson | null>(null);

  const hasRoom = people.length < places;
  const isInvalid = complaint !== null || undefined;
  const describedBy = isInvalid && errorId;

  function choose(person: ChosenPerson, nextToFocus?: HTMLElement) {
    const topOfNext = () => nextToFocus?.getBoundingClientRect().top ?? 0;
    const topBefore = topOfNext();
    flushSync(() => {
      onChange([...people, person]);
      onTextChange("");
      setJustAdded(person);
    });
    const moved = topOfNext() - topBefore;
    if (boxRef.current && moved !== 0) window.scrollBy({ top: moved, behavior: "instant" });
    const added = listRef.current?.querySelector<HTMLElement>("li:last-child button");
    const box = boxRef.current;
    (box ? (nextToFocus ?? box) : added)?.focus();
  }

  function remove(person: ChosenPerson) {
    onChange(people.filter(({ id }) => id !== person.id));
    setJustAdded(null);
  }

  return (
    <Field data-invalid={isInvalid}>
      <div role="status" className="sr-only w-px!">
        {justAdded ? (
          <span key={justAdded.id}>
            {justAdded.id === viewer.id
              ? t("game.played.youAdded")
              : t("game.played.personAdded", { name: justAdded.name })}
          </span>
        ) : null}
      </div>
      {people.length > 0 ? (
        <ul ref={listRef} aria-labelledby={headingId}>
          {people.map((person) => (
            <ChosenRow
              key={person.id}
              person={person}
              headingId={headingId}
              onRemove={() => remove(person)}
              complaintId={hasRoom ? undefined : describedBy}
            />
          ))}
        </ul>
      ) : null}

      <PlayerPicker
        boxRef={boxRef}
        text={text}
        onTextChange={(typed) => {
          onTextChange(typed);
          setJustAdded(null);
        }}
        chosenIds={chosenIds}
        viewer={viewer}
        group={group}
        refusals={refusals}
        onChoose={choose}
        hasRoom={hasRoom}
        errorId={describedBy}
      />
      <FieldError id={errorId}>{complaint}</FieldError>
    </Field>
  );
}

interface ChosenRowProps {
  person: ChosenPerson;
  headingId: string;
  onRemove: () => void;
  complaintId: string | undefined;
}

function ChosenRow({ person: { name }, headingId, onRemove, complaintId }: ChosenRowProps) {
  const t = useTranslations("common.actions");
  const rowRef = useFocusAfterRow(headingId);

  return (
    <li ref={rowRef} className="flex min-h-11 items-center justify-between gap-2">
      <TypographySmall as="span" className="min-w-0 leading-normal wrap-anywhere">
        {name}
      </TypographySmall>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="min-h-11 min-w-11"
        aria-label={t("removePerson", { name })}
        onClick={onRemove}
        data-invalid={complaintId ? "" : undefined}
        aria-describedby={complaintId}
      >
        <X aria-hidden="true" />
      </Button>
    </li>
  );
}
