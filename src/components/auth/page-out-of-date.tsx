"use client";

import { PagePrompt } from "@/components/playground/page-prompt";
import { useTranslations } from "next-intl";

export function PageOutOfDate() {
  const t = useTranslations();

  return (
    <PagePrompt
      slot="page-out-of-date"
      title={t("auth.pageOutOfDate")}
      action={t("common.live.reload")}
      onAction={() => window.location.reload()}
      alwaysTakesFocus
    />
  );
}
