import type { SportType } from "@/graphql/enums.generated";
import type { Translator } from "@/i18n/translator";
import { namesOfTwoSides } from "./score/side-name";
import type { SideNameFragment } from "./score/side-name.generated";

interface NamedGame {
  group: { name: string } | null;
  sides: SideNameFragment[];
  sportType: SportType;
}

export function gameName({ group, sides, sportType }: NamedGame, t: Translator): string {
  return group?.name ?? namesOfTwoSides(sides)?.join(" – ") ?? t(`sports.${sportType}`);
}
