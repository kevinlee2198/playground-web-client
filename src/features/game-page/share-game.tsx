"use client";

import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import type { GameDetailFragment } from "@/features/game/game-detail.generated";
import { GameVisibility } from "@/graphql/enums.generated";
import { cn } from "@/lib/utils";
import { Share2 } from "lucide-react";
import { useTranslations } from "next-intl";

type SharedGame = Pick<GameDetailFragment, "visibility" | "shareToken">;

function opensForOthers({ visibility, shareToken }: SharedGame): boolean {
  return (
    visibility === GameVisibility.PUBLIC ||
    visibility === GameVisibility.PROTECTED ||
    (visibility === GameVisibility.LINK && shareToken !== null)
  );
}

function addressOf({ shareToken }: SharedGame): string {
  const address = new URL(window.location.pathname, window.location.origin);
  if (shareToken !== null) address.searchParams.set("token", shareToken);
  return address.href;
}

interface ShareGameProps {
  game: SharedGame;
  className?: string;
}

export function ShareGame({ game, className }: ShareGameProps) {
  const t = useTranslations();

  if (!opensForOthers(game)) return null;

  async function handleShare(): Promise<void> {
    const url = addressOf(game);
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
