import { isDateOnly, type GamePlan } from "@/lib/game-date";

type DayOfGame = Pick<GamePlan, "localStart"> & Partial<Pick<GamePlan, "startDay">>;

export function gamesByDay<TGame extends DayOfGame>(
  games: TGame[],
  { latestFirst = false } = {},
): [string, TGame[]][] {
  const days = new Map<string, TGame[]>();
  for (const game of games) {
    const day = isDateOnly(game) ? game.startDay : game.localStart.slice(0, 10);
    days.set(day, [...(days.get(day) ?? []), game]);
  }
  return [...days].sort(([a], [b]) => (latestFirst ? b.localeCompare(a) : a.localeCompare(b)));
}
