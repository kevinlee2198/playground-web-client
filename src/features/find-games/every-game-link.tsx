"use client";

import { FILTERS_HEADING_ID } from "@/features/find-games/game-list-filters";
import { buttonVariants } from "@/components/ui/button-variants";
import { useLatestParams } from "@/hooks/use-latest-params";
import { Link } from "@/i18n/navigation";
import { focusHeading } from "@/lib/focus-heading";
import { useTranslations } from "next-intl";

export function EveryGameLink() {
  const t = useTranslations("game.filters");
  const { latestParams, changeParams } = useLatestParams();

  return (
    <Link
      href="/games"
      className={buttonVariants()}
      onNavigate={(event) => {
        event.preventDefault();
        focusHeading(FILTERS_HEADING_ID);
        changeParams(Object.fromEntries([...latestParams.keys()].map((key) => [key, null])));
      }}
    >
      {t("clearFilters")}
    </Link>
  );
}
