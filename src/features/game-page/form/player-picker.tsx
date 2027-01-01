import { Button } from "@/components/ui/button";
import { FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { FoundPerson } from "@/features/search/found-person";
import { PeopleSearch } from "@/features/search/people-search";
import { useSearch } from "@/features/search/use-search-results";
import { TYPED_NAME_MAX_LENGTH } from "@/lib/constants";
import { UserPlus } from "lucide-react";
import { useTranslations } from "next-intl";
import { type RefObject, useId, useMemo } from "react";
import { Consequence } from "./game-form-fields";
import { type GroupOfPeople, GroupPeople } from "./group-people";
import type { ChosenPerson } from "./played-game";
import { playerSearch } from "./search-players";

const MOST_OF_EACH_KIND = 5;

interface PlayerPickerProps {
  boxRef: RefObject<HTMLInputElement | null>;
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
  onChoose,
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
          <div>
            <PeopleSearch
              text={text}
              search={search}
              renderPerson={({ username, ...person }) => (
                <FoundPerson
                  name={person.name}
                  username={username}
                  group={person.athlete.memberId ? group?.name : undefined}
                  takenAs={chosenIds.has(person.id) ? t("search.chosen") : null}
                  onChoose={() => onChoose(person)}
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
            <Consequence>
              {typedName && search.hasMore ? t("game.played.moreFound") : null}
            </Consequence>
          </div>
        </>
      ) : null}
      {group ? (
        <GroupPeople
          key={`${group.id} ${refusals}`}
          group={group}
          viewerId={viewer.id}
          chosenIds={chosenIds}
          onChoose={onChoose}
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
                onChoose({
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
              onClick={() => onChoose(viewer)}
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
