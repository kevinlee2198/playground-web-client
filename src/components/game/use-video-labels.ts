import type { MediaSource } from "@/graphql/enums.generated";
import { getMediaSiteName } from "@/lib/constants";
import { useTranslations } from "next-intl";

export function useVideoLabels(title: string | null, source: MediaSource) {
  const t = useTranslations("game.media");
  const site = getMediaSiteName(source);

  if (title !== null) return { name: title, play: t("playVideo", { title }) };
  if (site !== null) {
    return { name: t("siteVideo", { site }), play: t("playSiteVideo", { site }) };
  }
  return { name: t("type.VIDEO"), play: t("playUntitledVideo") };
}
