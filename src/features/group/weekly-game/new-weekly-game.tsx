"use client";

import { useMoveOn } from "@/components/playground/arrival";
import { useToday } from "@/features/game-page/form/played-day-field";
import { sportInput } from "@/features/game-page/form/sport-input";
import { useChange } from "@/hooks/use-change";
import { placeInputOf } from "@/lib/place";
import { useState } from "react";
import { createWeeklyGame } from "./actions";
import { WeeklyGameForm, type WeeklyGameValues } from "./weekly-game-form";
import type { NewWeeklyGamePageQuery } from "./weekly-game-pages.generated";

interface NewWeeklyGameProps {
  group: Pick<NonNullable<NewWeeklyGamePageQuery["group"]>, "id" | "sportType">;
}

export function NewWeeklyGame({ group }: NewWeeklyGameProps) {
  const moveOn = useMoveOn();
  const today = useToday();
  const [isSaving, send] = useChange();
  const [requestId] = useState(() => crypto.randomUUID());
  const [isInputRefused, setIsInputRefused] = useState(false);
  const [opened] = useState<WeeklyGameValues>(() => ({
    name: "",
    sportType: group.sportType,
    format: undefined,
    rules: {},
    days: [],
    everyWeeks: 1,
    firstDay: today,
    hasLastDay: false,
    lastDay: today,
    startTime: "19:00",
    durationMinutes: 90,
    places: undefined,
    place: null,
    court: "",
  }));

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
      isSaving={isSaving}
      isInputRefused={isInputRefused}
      onSave={create}
    />
  );
}
