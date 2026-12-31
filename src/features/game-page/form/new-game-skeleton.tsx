import { Skeleton } from "@/components/ui/skeleton";
import { useTranslations } from "next-intl";
import type { ComponentProps } from "react";
import { NewGamePage } from "./new-game-page";

export function NewGameSkeleton({ way }: Pick<ComponentProps<typeof NewGamePage>, "way">) {
  const t = useTranslations("common");

  return (
    <NewGamePage way={way}>
      <div className="space-y-6" role="status" aria-label={t("pending.loading")}>
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-48 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    </NewGamePage>
  );
}
