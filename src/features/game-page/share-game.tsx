"use client";

import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import type { GameDetailFragment } from "@/features/game/game-detail.generated";
import { type GameLink, gamePath, opensForEveryone } from "@/features/game/game-link";
import { getPathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { Share2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

interface ShareGameProps {
  game: GameLink & Pick<GameDetailFragment, "visibility">;
  className?: string;
}

export function ShareGame({ game, className }: ShareGameProps) {
  const t = useTranslations();
  const locale = useLocale();

  if (!opensForEveryone(game.visibility) && game.shareToken === null) return null;

  async function handleShare(): Promise<void> {
    const url = window.location.origin + getPathname({ href: gamePath(game), locale });
    try {
      if (navigator.share) {
        await navigator.share({ url });
        return;
      }
      await navigator.clipboard.writeText(url);
      toast.add({ title: t("common.success.linkCopied"), type: "success" });
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      toast.add({ title: t("common.outcomes.failed"), type: "error" });
    }
  }

  return (
    <Button variant="outline" onClick={handleShare} className={cn("min-h-11", className)}>
      <Share2 className="mr-2 h-4 w-4" aria-hidden="true" />
      {t("common.actions.share")}
    </Button>
  );
}
