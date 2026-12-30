import type { Translator } from "@/i18n/translator";

export function removeMemberLabels(names: string[], t: Translator): string[] {
  return names.map((name, index) =>
    names.indexOf(name) === names.lastIndexOf(name)
      ? t("game.participants.removeMemberNamed", { name })
      : t("game.participants.removeMemberAt", {
          name,
          position: index + 1,
          count: names.length,
        }),
  );
}
