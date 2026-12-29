"use client";

import { ChosenContent } from "@/components/playground/choice-loading";
import { Tabs,TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useLatestParams } from "@/hooks/use-latest-params";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

const TABS = [
  { value: "games", labelKey: "nav.games" },
  { value: "table", labelKey: "leagues.tabs.table" },
  { value: "teams", labelKey: "leagues.tabs.teams" },
] as const;
type LeagueTab = (typeof TABS)[number]["value"];

export function LeagueTabs(panels: Record<LeagueTab, ReactNode>) {
  const t = useTranslations();
  const { latestParams, changeParams } = useLatestParams();
  const asked = latestParams.get("tab");

  return (
    <Tabs
      value={TABS.find(({ value }) => value === asked)?.value ?? "games"}
      onValueChange={(tab: LeagueTab) => changeParams({ tab }, "withoutReading")}
    >
      <TabsList className="grid w-full max-w-md grid-cols-3">
        {TABS.map(({ value, labelKey }) => (
          <TabsTrigger key={value} value={value}>
            {t(labelKey)}
          </TabsTrigger>
        ))}
      </TabsList>
      <ChosenContent>
        {TABS.map(({ value }) => (
          <TabsContent key={value} value={value} keepMounted className="mt-4">
            {panels[value]}
          </TabsContent>
        ))}
      </ChosenContent>
    </Tabs>
  );
}
