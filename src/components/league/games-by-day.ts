import { isDateOnly, type GameDateSource } from "@/lib/game-date";

export function gamesByDay<TGame extends GameDateSource>(games: TGame[]): [string, TGame[]][] {
  const days = new Map<string, TGame[]>();
  for (const game of games) {
    const day = isDateOnly(game) ? game.startDay : game.localStart.slice(0, 10);
    days.set(day, [...(days.get(day) ?? []), game]);
  }
  return [...days].sort(([a], [b]) => a.localeCompare(b));
}
