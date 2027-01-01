"use client";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useLatestParams } from "@/hooks/use-latest-params";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

const TABS = ["next", "results"] as const;
type GroupTab = (typeof TABS)[number];

export function GroupTabs(panels: Record<GroupTab, ReactNode>) {
  const t = useTranslations("groups.tabs");
  const { latestParams, changeParams } = useLatestParams();
  const asked = latestParams.get("tab");

  return (
    <Tabs
      value={TABS.find((tab) => tab === asked) ?? "next"}
      onValueChange={(tab: GroupTab) => changeParams({ tab }, "withoutReading")}
    >
      <TabsList className="grid w-full max-w-md grid-cols-2">
        {TABS.map((tab) => (
          <TabsTrigger key={tab} value={tab}>
            {t(tab)}
          </TabsTrigger>
        ))}
      </TabsList>
      {TABS.map((tab) => (
        <TabsContent key={tab} value={tab} keepMounted className="mt-4">
          {panels[tab]}
        </TabsContent>
      ))}
    </Tabs>
  );
}
