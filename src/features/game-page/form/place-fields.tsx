"use client";

import { LocationAutocomplete } from "@/components/location/location-autocomplete";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { GameVisibility } from "@/graphql/enums.generated";
import type { PickedPlace } from "@/lib/place";
import { useTranslations } from "next-intl";
import { usePositionNearby } from "./use-position-nearby";

export const MAX_COURT_LENGTH = 50;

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
  const { near, look } = usePositionNearby();

  let hint: string | null = null;
  const isOwn = place && !place.venue && !place.mapPlaceId;
  if (isOwn && !isRecorded && visibility !== GameVisibility.PRIVATE) {
    if (place.address) hint = t("addressIsPublic");
    else if (visibility !== GameVisibility.LINK) hint = t("pickForPeopleNearby");
  }

  return (
    <>
      <Field onFocus={look}>
        <FieldLabel htmlFor="place">{t("place")}</FieldLabel>
        <LocationAutocomplete
          id="place"
          aria-describedby={hint ? "place-hint" : undefined}
          allowsTyped
          near={near}
          value={place}
          onSelect={onPlaceChange}
          onClear={() => {
            onPlaceChange(null);
            onCourtChange("");
          }}
          readOnly={readOnly}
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
            readOnly={readOnly}
          />
        </Field>
      )}
    </>
  );
}
