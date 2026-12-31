"use client";

import { TypographyMuted } from "@/components/ui/typography";
import { useFormatForViewer } from "@/hooks/use-format-for-viewer";
import { useTranslations } from "next-intl";

interface StaffDateProps {
  date: string;
  sentence?: "since" | "copies.asOf";
  id?: string;
}

export function StaffDate({ date, sentence, id }: StaffDateProps) {
  const t = useTranslations("report.staff");
  const formatForViewer = useFormatForViewer();
  const shown = formatForViewer(new Date(date), { dateStyle: "medium", timeStyle: "short" });

  return (
    <TypographyMuted as="span" id={id}>
      <time dateTime={date} className="inline-block min-w-44 tabular-nums">
        {shown && sentence ? t(sentence, { date: shown }) : shown || "\u00a0"}
      </time>
    </TypographyMuted>
  );
}
