"use client";

import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { TypographySmall } from "@/components/ui/typography";
import { FoundPerson } from "@/features/search/found-person";
import { PeopleSearch } from "@/features/search/people-search";
import { useSearch } from "@/features/search/use-search-results";
import { useFocusAfterRow } from "@/hooks/use-focus-after-row";
import { TYPED_NAME_MAX_LENGTH } from "@/lib/constants";
import { UserPlus, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { ChosenPerson } from "./played-game";
import { searchPlayers } from "./search-players";

interface SidePeopleFieldProps {
  headingId: string;
  people: ChosenPerson[];
  onChange: (people: ChosenPerson[]) => void;
  text: string;
  onTextChange: (text: string) => void;
  places: number;
  chosenIds: ReadonlySet<string>;
  viewer: ChosenPerson;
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
  complaint,
}: SidePeopleFieldProps) {
  const t = useTranslations();
  const id = useId();
  const errorId = `${id}-error`;
  const boxRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const search = useSearch(text, 10, searchPlayers);
  const [justAdded, setJustAdded] = useState<string | null>(null);

  const hasRoom = people.length < places;
  const typedName = text.trim();
  const isNameTooLong = typedName.length > TYPED_NAME_MAX_LENGTH;
  const isSearchOver = search.debouncedValue === typedName && !search.isPending;
  const isInvalid = complaint !== null || undefined;
  const describedBy = isInvalid && errorId;

  function choose(person: ChosenPerson) {
    flushSync(() => {
      onChange([...people, person]);
      onTextChange("");
      setJustAdded(person.name);
    });
    const added = listRef.current?.querySelector<HTMLElement>("li:last-child button");
    (boxRef.current ?? added)?.focus();
  }

  function remove(person: ChosenPerson) {
    onChange(people.filter(({ id }) => id !== person.id));
    setJustAdded(null);
  }

  return (
    <Field data-invalid={isInvalid}>
      <div role="status" className="sr-only w-px!">
        {justAdded ? t("game.played.personAdded", { name: justAdded }) : null}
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

      {hasRoom ? (
        <>
          <FieldLabel htmlFor={id}>{t("game.played.addPlayers")}</FieldLabel>
          <PeopleSearch
            text={text}
            search={search}
            renderPerson={({ username, ...person }) => (
              <FoundPerson
                name={person.name}
                username={username}
                takenAs={chosenIds.has(person.id) ? t("search.chosen") : null}
                onChoose={() => choose(person)}
              />
            )}
          >
            <Input
              ref={boxRef}
              id={id}
              className="h-11"
              autoComplete="off"
              spellCheck={false}
              placeholder={t("game.played.searchOrType")}
              value={text}
              onChange={({ target }) => {
                onTextChange(target.value);
                setJustAdded(null);
              }}
              aria-invalid={isInvalid}
              aria-describedby={describedBy}
            />
          </PeopleSearch>
          {isNameTooLong ? (
            <FieldError>{t("common.errors.tooLong", { max: TYPED_NAME_MAX_LENGTH })}</FieldError>
          ) : null}
          {typedName && !isNameTooLong && isSearchOver ? (
            <Button
              type="button"
              variant="outline"
              className="h-auto min-h-11 justify-start whitespace-normal"
              onClick={() =>
                choose({
                  id: crypto.randomUUID(),
                  name: typedName,
                  athlete: { newGuestName: typedName },
                })
              }
            >
              <UserPlus data-icon="inline-start" aria-hidden="true" />
              <span className="min-w-0 text-left wrap-anywhere">
                {t("game.played.addNamed", { name: typedName })}
              </span>
            </Button>
          ) : null}
          {!chosenIds.has(viewer.id) ? (
            <Button
              type="button"
              variant="ghost"
              className="min-h-11 justify-start"
              onClick={() => choose(viewer)}
            >
              <UserPlus data-icon="inline-start" aria-hidden="true" />
              {t("game.played.addMe")}
            </Button>
          ) : null}
        </>
      ) : null}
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
