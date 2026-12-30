"use client";

import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useLatestParams } from "@/hooks/use-latest-params";
import { useTranslations } from "next-intl";

const TABS = [
  { value: "discover", labelKey: "game.discover.title", clears: { myGames: null, myGamesFilter: null } },
  { value: "my", labelKey: "game.browse", clears: { radius: null } },
  {
    value: "groups",
    labelKey: "leagues.mine.title",
    clears: { myGames: null, myGamesFilter: null, radius: null },
  },
] as const;

export function GamePageTabs() {
  const t = useTranslations();
  const { latestParams, changeParams } = useLatestParams();
  const asked = latestParams.get("tab");

  return (
    <Tabs
      value={TABS.find(({ value }) => value === asked)?.value ?? "my"}
      onValueChange={(tab) =>
        changeParams({ tab, ...TABS.find(({ value }) => value === tab)?.clears })
      }
    >
      <TabsList className="flex w-full max-w-md">
        {TABS.map(({ value, labelKey }) => (
          <TabsTrigger key={value} value={value}>
            {t(labelKey)}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );
}
