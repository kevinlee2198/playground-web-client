"use client";

import { useMoveOn } from "@/components/playground/arrival";
import { useChange } from "@/hooks/use-change";
import { useState } from "react";
import { createWeeklyGame } from "./actions";
import { newWeeklyGameInput } from "./new-weekly-game-input";
import { WeeklyGameForm, type WeeklyGameValues } from "./weekly-game-form";
import type { NewWeeklyGamePageQuery } from "./weekly-game-pages.generated";

interface NewWeeklyGameProps {
  group: Pick<NonNullable<NewWeeklyGamePageQuery["group"]>, "id" | "sportType">;
  today: string;
}

export function NewWeeklyGame({ group, today }: NewWeeklyGameProps) {
  const moveOn = useMoveOn();
  const [isSaving, send] = useChange();
  const [requestId] = useState(() => crypto.randomUUID());
  const [isInputRefused, setIsInputRefused] = useState(false);
  const [opened] = useState<WeeklyGameValues>(() => ({
    name: "",
    sportType: group.sportType,
    format: undefined,
    rules: {},
    hasOtherDays: false,
    oldLastDay: today,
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
        createWeeklyGame(owner, { requestId, groupId: group.id, ...newWeeklyGameInput(values) }),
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
      onEdit={() => setIsInputRefused(false)}
      onSave={create}
    />
  );
}
