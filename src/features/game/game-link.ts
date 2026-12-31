import { GameVisibility } from "@/graphql/enums.generated";
import type { AnswerableGameFragment } from "./answers/answerable-game.generated";

export type GameLink = Pick<AnswerableGameFragment, "id" | "shareToken">;

export function gamePath({ id, shareToken }: GameLink): string {
  const path = `/game/${id}`;
  return shareToken === null ? path : `${path}?token=${encodeURIComponent(shareToken)}`;
}

export function opensForEveryone(visibility: GameVisibility): boolean {
  return visibility === GameVisibility.PUBLIC || visibility === GameVisibility.PROTECTED;
}
