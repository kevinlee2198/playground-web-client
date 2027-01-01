import type { Translator } from "@/i18n/translator";
import type { GameCardFragment } from "./game-card.generated";
import { enteredNameOf } from "./score/side-name";
import type { SideNameFragment } from "./score/side-name.generated";

interface NamedGame extends Pick<GameCardFragment, "sportType"> {
  group: { name: string } | null;
  sides: SideNameFragment[];
}

export function gameName({ group, sides, sportType }: NamedGame, t: Translator): string {
  if (group) return group.name;
  const names = sides.flatMap((side) => enteredNameOf(side) ?? []);
  return names.length === 2 ? names.join(" – ") : t(`sports.${sportType}`);
}
