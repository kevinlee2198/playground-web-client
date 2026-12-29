import { ParticipationType } from "@/graphql/enums.generated";
import type { Translator } from "@/i18n/translator";
import type { SideNameFragment } from "./side-name.generated";

export function enteredNameOf({ name, athletes }: SideNameFragment): string | null {
  if (name) return name;

  const names = athletes.flatMap(({ person }) => person.name ?? []);
  if (names.length === 0) return null;
  if (names.length === 2 && athletes.length === 2) return names.join(" & ");
  const shown = names.slice(0, 2);
  const others = athletes.length - shown.length;
  return others === 0 ? shown[0] : `${shown.join(", ")} +${others}`;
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
