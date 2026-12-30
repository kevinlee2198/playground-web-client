"use client";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useLatestParams } from "@/hooks/use-latest-params";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

const LISTS = ["coming", "earlier"] as const;
type ShownList = (typeof LISTS)[number];

interface ComingAndEarlierProps extends Record<ShownList, ReactNode> {
  first: ShownList;
}

export function ComingAndEarlier({ first, ...panels }: ComingAndEarlierProps) {
  const t = useTranslations("leagues.games");
  const { latestParams, changeParams } = useLatestParams();
  const asked = latestParams.get("when");

  return (
    <Tabs
      value={LISTS.find((list) => list === asked) ?? first}
      onValueChange={(when: ShownList) => changeParams({ when }, "withoutReading")}
    >
      <TabsList variant="line">
        {LISTS.map((list) => (
          <TabsTrigger key={list} value={list}>
            {t(list)}
          </TabsTrigger>
        ))}
      </TabsList>
      {LISTS.map((list) => (
        <TabsContent key={list} value={list} keepMounted className="mt-2">
          {panels[list]}
        </TabsContent>
      ))}
    </Tabs>
  );
}
