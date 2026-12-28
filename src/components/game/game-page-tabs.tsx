"use client";

import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useLatestParams } from "@/hooks/use-latest-params";
import { useTranslations } from "next-intl";

export function GamePageTabs() {
  const t = useTranslations();
  const { latestParams, changeParams } = useLatestParams();

  return (
    <Tabs
      value={latestParams.get("tab") === "discover" ? "discover" : "my"}
      onValueChange={(tab) =>
        changeParams(
          tab === "discover" ? { tab, myGames: null, myGamesFilter: null } : { tab, radius: null },
        )
      }
    >
      <TabsList className="grid w-full max-w-md grid-cols-2">
        <TabsTrigger value="discover">{t("game.discover.title")}</TabsTrigger>
        <TabsTrigger value="my">{t("game.browse")}</TabsTrigger>
      </TabsList>
    </Tabs>
  );
}
