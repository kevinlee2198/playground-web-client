"use client";

import { ChosenContent } from "@/components/playground/choice-loading";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useLatestParams } from "@/hooks/use-latest-params";
import type { ReactNode } from "react";

interface PageTab {
  value: string;
  label: string;
  above?: ReactNode;
  content: ReactNode;
}

export function pagePanelId(tab: string) {
  return `page-panel-${tab}`;
}

export function PageTabs({ tabs }: { tabs: [PageTab, ...PageTab[]] }) {
  const { latestParams, changeParams } = useLatestParams();
  const asked = latestParams.get("tab");
  const { value: chosen, above } = tabs.find(({ value }) => value === asked) ?? tabs[0];

  return (
    <Tabs
      value={chosen}
      onValueChange={(tab: string) => changeParams({ tab }, "withoutReading")}
    >
      <TabsList className="grid w-full max-w-md auto-cols-fr grid-flow-col">
        {tabs.map(({ value, label }) => (
          <TabsTrigger key={value} value={value}>
            {label}
          </TabsTrigger>
        ))}
      </TabsList>
      {above}
      <ChosenContent>
        {tabs.map(({ value, content }) => (
          <TabsContent
            key={value}
            id={pagePanelId(value)}
            value={value}
            keepMounted
            className="mt-4"
          >
            {content}
          </TabsContent>
        ))}
      </ChosenContent>
    </Tabs>
  );
}
