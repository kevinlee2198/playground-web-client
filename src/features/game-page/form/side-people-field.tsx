"use client";

import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { TypographySmall } from "@/components/ui/typography";
import type { GroupToAddToFragment } from "@/features/game-page/reads/groups-to-add-to.generated";
import { FoundPerson } from "@/features/search/found-person";
import { PeopleSearch } from "@/features/search/people-search";
import { useSearch } from "@/features/search/use-search-results";
import { useFocusAfterRow } from "@/hooks/use-focus-after-row";
import { TYPED_NAME_MAX_LENGTH } from "@/lib/constants";
import { UserPlus, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { type RefObject, useId, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { type GroupOfPeople, GroupPeople } from "./group-people";
import type { ChosenPerson } from "./played-game";
import { playerSearch } from "./search-players";

const MOST_OF_EACH_KIND = 5;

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

interface PlayerPickerProps {
  boxRef?: RefObject<HTMLInputElement | null>;
  text: string;
  onTextChange: (text: string) => void;
  chosenIds: ReadonlySet<string>;
  viewer: ChosenPerson;
  group: GroupOfPeople | null;
  refusals: number;
  onChoose: (person: ChosenPerson, nextToFocus?: HTMLElement) => void;
  hasRoom?: boolean;
  errorId?: string;
}

export function PlayerPicker({
  boxRef,
  text,
  onTextChange,
  chosenIds,
  viewer,
  group,
  refusals,
  onChoose: choose,
  hasRoom = true,
  errorId,
}: PlayerPickerProps) {
  const t = useTranslations();
  const id = useId();
  const searchPlayers = useMemo(() => playerSearch(viewer.id, group?.id), [viewer.id, group?.id]);
  const search = useSearch(text, MOST_OF_EACH_KIND, searchPlayers);

  const typedName = text.trim();
  const isNameTooLong = typedName.length > TYPED_NAME_MAX_LENGTH;
  const isSearchOver = search.debouncedValue === typedName && !search.isPending;

  return (
    <>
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
                group={person.athlete.memberId ? group?.name : undefined}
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
              onChange={({ target }) => onTextChange(target.value)}
              aria-invalid={errorId !== undefined || undefined}
              aria-describedby={errorId}
            />
          </PeopleSearch>
        </>
      ) : null}
      {group ? (
        <GroupPeople
          key={`${group.id} ${refusals}`}
          group={group}
          viewerId={viewer.id}
          chosenIds={chosenIds}
          onChoose={choose}
          isHidden={!hasRoom || typedName !== ""}
        />
      ) : null}
      {hasRoom ? (
        <>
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
    </>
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
