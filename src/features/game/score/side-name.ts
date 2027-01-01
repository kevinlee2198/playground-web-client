import { ParticipationType } from "@/graphql/enums.generated";
import type { Translator } from "@/i18n/translator";
import type { SideNameFragment } from "./side-name.generated";

export function enteredNameOf({ name, athletes }: SideNameFragment): string | null {
  if (name) return name;

  const names = athletes.flatMap(({ person }) => person.name ?? []);
  if (names.length === 0) return null;
  const shown = names.slice(0, 2);
  const others = athletes.length - shown.length;
  return others === 0 ? shown.join(" & ") : `${shown.join(", ")} +${others}`;
}

export function namesOfTwoSides(sides: SideNameFragment[]): string[] | null {
  const names = sides.flatMap((side) => enteredNameOf(side) ?? []);
  return names.length === 2 ? names : null;
}

export function sideName(
  side: SideNameFragment,
  participationType: ParticipationType,
  t: Translator,
): string {
  const unnamed =
    participationType === ParticipationType.INDIVIDUAL
      ? "common.labels.athlete"
      : "leagues.team.unnamed";
  return enteredNameOf(side) ?? t(unnamed);
}
