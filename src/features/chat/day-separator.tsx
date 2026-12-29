"use client";

import { Marker, MarkerContent } from "@/components/ui/marker";
import { useFormatForViewer } from "@/hooks/use-format-for-viewer";
import { useNow, useTranslations } from "next-intl";
import { classifyDayLabel } from "./chat-thread-utils";

interface DaySeparatorProps {
  timestamp: string;
}

export function DaySeparator({ timestamp }: DaySeparatorProps) {
  const t = useTranslations("chat.thread");
  const tTime = useTranslations("chat.time");
  const formatForViewer = useFormatForViewer();
  const now = useNow();

  const kind = classifyDayLabel(timestamp, now);

  let label: string;
  switch (kind.kind) {
    case "today":
      label = t("today");
      break;
    case "yesterday":
      label = tTime("yesterday");
      break;
    case "date":
      label = formatForViewer(
        new Date(timestamp),
        kind.withYear
          ? { month: "long", day: "numeric", year: "numeric" }
          : { month: "long", day: "numeric" },
      );
      break;
  }

  return (
    <Marker variant="separator" aria-hidden="true" className="my-2">
      <MarkerContent>{label}</MarkerContent>
    </Marker>
  );
}
