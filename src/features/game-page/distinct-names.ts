import type { Translator } from "@/i18n/translator";

export function distinctNames(names: string[], t: Translator): string[] {
  return names.map((name, index) =>
    names.indexOf(name) === names.lastIndexOf(name)
      ? name
      : t("game.participants.nameAt", { name, position: index + 1, count: names.length }),
  );
}
