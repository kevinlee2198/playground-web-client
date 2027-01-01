"use client";

import { useMoveOn } from "@/components/playground/arrival";
import { TypographyMuted } from "@/components/ui/typography";
import { changedCourt, changedValues } from "@/features/game-page/form/changed-values";
import { sportInput } from "@/features/game-page/form/sport-input";
import { GameStatus } from "@/graphql/enums.generated";
import type { UpdateGameSeriesInput } from "@/graphql/inputs.generated";
import { useChange } from "@/hooks/use-change";
import { formatDayOfGame } from "@/lib/game-date";
import { placeInputOf } from "@/lib/place";
import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";
import { changeWeeklyGame } from "./actions";
import { filledInFrom } from "./filled-in";
import { WeeklyGameForm, type WeeklyGameValues } from "./weekly-game-form";
import type { OpenedWeeklyGameFragment } from "./weekly-game-pages.generated";

function changedInput(
  seriesId: string,
  opened: WeeklyGameValues,
  values: WeeklyGameValues,
): UpdateGameSeriesInput | null {
  const changed = changedValues(opened, { ...values, name: values.name.trim() });
  if (Object.keys(changed).length === 0) return null;

  return {
    seriesId,
    name: changed.name === "" ? null : changed.name,
    startTime: changed.startTime,
    durationMinutes: changed.durationMinutes,
    places: changed.places,
    place: changed.place && placeInputOf(changed.place),
    court: changedCourt(changed, values.court),
    gameDefaults: changed.format && sportInput(values.sportType!, values.format, values.rules),
  };
}

interface ChangeWeeklyGameProps {
  groupId: string;
  weeklyGame: OpenedWeeklyGameFragment;
  today: string;
}

export function ChangeWeeklyGame({ groupId, weeklyGame, today }: ChangeWeeklyGameProps) {
  const moveOn = useMoveOn();
  const [isSaving, send] = useChange();
  const [opened] = useState(() => filledInFrom(weeklyGame, today));

  function save(values: WeeklyGameValues) {
    const openGroup = () => moveOn(`/group/${groupId}`);
    const input = changedInput(weeklyGame.id, opened, values);
    if (!input) return openGroup();
    send((owner) => changeWeeklyGame(owner, input), { worked: openGroup });
  }

  return (
    <WeeklyGameForm opened={opened} today={today} isChange isSaving={isSaving} onSave={save}>
      <TouchedGames games={weeklyGame.comingGames} />
    </WeeklyGameForm>
  );
}

function TouchedGames({ games }: { games: OpenedWeeklyGameFragment["comingGames"] }) {
  const t = useTranslations("groups.weekly.change");
  const format = useFormatter();

  const scheduled = games.filter(({ gameStatus }) => gameStatus === GameStatus.SCHEDULED);

  function sentenceAbout(named: typeof games, sentence: "touches" | "leaves") {
    const days = named.map((game) => formatDayOfGame(format, game));
    return days.length > 0
      ? t(sentence, { count: days.length, games: format.list(days) })
      : null;
  }

  const sentences = [
    sentenceAbout(scheduled.filter(({ changedByHand }) => !changedByHand), "touches"),
    sentenceAbout(scheduled.filter(({ changedByHand }) => changedByHand), "leaves"),
  ]
    .filter(Boolean)
    .join(" ");
  return sentences ? <TypographyMuted className="text-pretty">{sentences}</TypographyMuted> : null;
}
