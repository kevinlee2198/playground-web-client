"use client";

import { LoadingStatus } from "@/components/ui/loading-status";
import { useLastsLonger } from "@/hooks/use-lasts-longer";
import { useLatestParams } from "@/hooks/use-latest-params";
import { useTranslations } from "next-intl";

const SHOW_LOADING_AFTER_MS = 300;

export function ChoiceLoading() {
  const t = useTranslations("common.pending");
  const { isOpening } = useLatestParams();
  const isSlow = useLastsLonger(isOpening, SHOW_LOADING_AFTER_MS);

  return (
    <div className="size-4 shrink-0">
      <LoadingStatus loading={isSlow} label={t("loading")} />
    </div>
  );
}
