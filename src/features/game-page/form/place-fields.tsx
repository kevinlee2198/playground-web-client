"use client";

import { LocationAutocomplete } from "@/components/location/location-autocomplete";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { GameVisibility } from "@/graphql/enums.generated";
import type { PickedPlace } from "@/lib/place";
import { useTranslations } from "next-intl";
import { usePositionNearby } from "./use-position-nearby";

export const MAX_COURT_LENGTH = 50;

interface PlaceFieldProps {
  place: PickedPlace | null;
  hint?: string | null;
  onChange: (place: PickedPlace | null) => void;
  readOnly: boolean;
}

export function PlaceField({ place, hint, onChange, readOnly }: PlaceFieldProps) {
  const t = useTranslations("game.form");
  const { near, look } = usePositionNearby();

  return (
    <Field onFocus={look}>
      <FieldLabel htmlFor="place">{t("place")}</FieldLabel>
      <LocationAutocomplete
        id="place"
        aria-describedby={hint ? "place-hint" : undefined}
        allowsTyped
        near={near}
        value={place}
        onSelect={onChange}
        onClear={() => onChange(null)}
        readOnly={readOnly}
      />
      {hint && <FieldDescription id="place-hint">{hint}</FieldDescription>}
    </Field>
  );
}

interface PlaceFieldsProps {
  place: PickedPlace | null;
  court: string;
  isRecorded?: boolean;
  visibility: GameVisibility;
  onPlaceChange: (place: PickedPlace | null) => void;
  onCourtChange: (court: string) => void;
  readOnly: boolean;
}

export function PlaceFields({
  place,
  court,
  isRecorded = false,
  visibility,
  onPlaceChange,
  onCourtChange,
  readOnly,
}: PlaceFieldsProps) {
  const t = useTranslations("game.form");

  let hint: string | null = null;
  const isOwn = place && !place.venue && !place.mapPlaceId;
  if (isOwn && !isRecorded && visibility !== GameVisibility.PRIVATE) {
    if (place.address) hint = t("addressIsPublic");
    else if (visibility !== GameVisibility.LINK) hint = t("pickForPeopleNearby");
  }

  return (
    <>
      <PlaceField
        place={place}
        hint={hint}
        onChange={(changed) => {
          onPlaceChange(changed);
          if (!changed) onCourtChange("");
        }}
        readOnly={readOnly}
      />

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
            readOnly={readOnly}
          />
        </Field>
      )}
    </>
  );
}
