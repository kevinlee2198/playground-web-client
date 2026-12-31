import { TypographyMuted } from "@/components/ui/typography";
import { GameVisibility } from "@/graphql/enums.generated";
import { useTranslations } from "next-intl";
import type { GameAudienceFragment } from "./game-audience.generated";
import { useAudienceName } from "./use-audience-name";

export function GameAudience({ game }: { game: GameAudienceFragment }) {
  const t = useTranslations("game.audience");
  const audienceName = useAudienceName(game);
  if (!Object.values(GameVisibility).includes(game.visibility)) return null;

  return (
    <TypographyMuted className="wrap-anywhere">
      {t("line", { audience: audienceName(game.visibility) })}
    </TypographyMuted>
  );
}
