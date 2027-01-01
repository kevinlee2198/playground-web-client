"use client";

import { useMoveOn } from "@/components/playground/arrival";
import { sportInput } from "@/features/game-page/form/sport-input";
import type { SportType } from "@/graphql/enums.generated";
import { useChange } from "@/hooks/use-change";
import { placeInputOf } from "@/lib/place";
import { useState } from "react";
import { createWeeklyGame } from "./actions";
import { filledInFrom } from "./filled-in";
import { WeeklyGameForm, type WeeklyGameValues } from "./weekly-game-form";
import type { NewWeeklyGamePageQuery, WeeklyGameDetailsFragment } from "./weekly-game-pages.generated";

interface NewWeeklyGameProps {
  group: Pick<NonNullable<NewWeeklyGamePageQuery["group"]>, "id" | "sportType">;
  ended?: WeeklyGameDetailsFragment | null;
  today: string;
  firstDay: string;
}

function emptyValues(sportType: SportType | null, firstDay: string): WeeklyGameValues {
  return {
    name: "",
    sportType,
    format: undefined,
    rules: {},
    days: [],
    everyWeeks: 1,
    firstDay,
    hasLastDay: false,
    lastDay: firstDay,
    startTime: "19:00",
    durationMinutes: 90,
    places: undefined,
    place: null,
    court: "",
  };
}

export function NewWeeklyGame({ group, ended, today, firstDay }: NewWeeklyGameProps) {
  const moveOn = useMoveOn();
  const [isSaving, send] = useChange();
  const [requestId] = useState(() => crypto.randomUUID());
  const [isInputRefused, setIsInputRefused] = useState(false);
  const [opened] = useState(() =>
    ended ? filledInFrom(ended, firstDay) : emptyValues(group.sportType, firstDay),
  );

  function create(values: WeeklyGameValues) {
    setIsInputRefused(false);
    send(
      (owner) =>
        createWeeklyGame(owner, {
          requestId,
          groupId: group.id,
          name: values.name.trim() || undefined,
          everyWeeks: values.everyWeeks,
          days: values.days,
          firstDay: values.firstDay,
          lastDay: values.hasLastDay ? values.lastDay : undefined,
          startTime: values.startTime,
          durationMinutes: values.durationMinutes!,
          places: values.places,
          place: values.place ? placeInputOf(values.place) : undefined,
          court: values.court || undefined,
          gameDefaults: sportInput(values.sportType!, values.format, values.rules),
        }),
      {
        worked: () => moveOn(`/group/${group.id}`),
        input: () => setIsInputRefused(true),
      },
    );
  }

  return (
    <WeeklyGameForm
      opened={opened}
      today={today}
      isSaving={isSaving}
      isInputRefused={isInputRefused}
      onSave={create}
    />
  );
}
