"use client";

import { LocationAutocomplete } from "@/components/location/location-autocomplete";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { GameVisibility } from "@/graphql/enums.generated";
import type { OwnPlaceInput } from "@/graphql/inputs.generated";
import { useTranslations } from "next-intl";

const MAX_COURT_LENGTH = 50;

interface PlaceFieldsProps {
  place: OwnPlaceInput | null;
  court: string;
  isRecorded?: boolean;
  visibility: GameVisibility;
  onPlaceChange: (place: OwnPlaceInput | null) => void;
  onCourtChange: (court: string) => void;
  disabled: boolean;
}

export function PlaceFields({
  place,
  court,
  isRecorded = false,
  visibility,
  onPlaceChange,
  onCourtChange,
  disabled,
}: PlaceFieldsProps) {
  const t = useTranslations("game.form");

  let hint: string | null = null;
  if (place && visibility !== GameVisibility.PRIVATE) {
    if (place.address) hint = t("addressIsPublic");
    else if (!isRecorded) hint = t("pickForPeopleNearby");
  }

  return (
    <>
      <Field>
        <FieldLabel htmlFor="place">{t("place")}</FieldLabel>
        <LocationAutocomplete
          id="place"
          aria-describedby={hint ? "place-hint" : undefined}
          allowsTyped
          value={place}
          onSelect={onPlaceChange}
          onClear={() => {
            onPlaceChange(null);
            onCourtChange("");
          }}
          disabled={disabled}
        />
        {hint && <FieldDescription id="place-hint">{hint}</FieldDescription>}
      </Field>

      {place && (
        <Field>
          <FieldLabel htmlFor="court">{t("court")}</FieldLabel>
          <Input
            id="court"
            name="court"
            autoComplete="off"
            maxLength={MAX_COURT_LENGTH}
            placeholder={t("courtExample")}
            value={court}
            onChange={({ target }) => onCourtChange(target.value)}
            disabled={disabled}
          />
        </Field>
      )}
    </>
  );
}
