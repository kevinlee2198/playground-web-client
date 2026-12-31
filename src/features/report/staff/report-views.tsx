"use client";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useLatestParams } from "@/hooks/use-latest-params";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

const VIEWS = ["waiting", "decided"] as const;
type View = (typeof VIEWS)[number];

export function ReportViews(panels: Record<View, ReactNode>) {
  const t = useTranslations("report.staff.view");
  const { latestParams, changeParams } = useLatestParams();
  const asked = latestParams.get("view");

  return (
    <Tabs
      value={VIEWS.find((view) => view === asked) ?? "waiting"}
      onValueChange={(view: View) => changeParams({ view }, "withoutReading")}
    >
      <TabsList className="grid w-full max-w-xs grid-cols-2">
        {VIEWS.map((view) => (
          <TabsTrigger key={view} value={view}>
            {t(view)}
          </TabsTrigger>
        ))}
      </TabsList>
      {VIEWS.map((view) => (
        <TabsContent key={view} value={view} keepMounted className="mt-4">
          {panels[view]}
        </TabsContent>
      ))}
    </Tabs>
  );
}
