import { GameVisibility } from "@/graphql/enums.generated";
import { useTranslations } from "next-intl";
import type { GameHomeFragment } from "./game-audience.generated";

export function useAudienceName({ belongsTo, group, league }: GameHomeFragment) {
  const t = useTranslations("game.audience");
  const name = group?.name ?? league?.name;

  return (visibility: GameVisibility) => {
    if (visibility !== GameVisibility.PRIVATE) return t(visibility);
    return name ? t("onlyNamed", { name }) : t(`only.${belongsTo}`);
  };
}
