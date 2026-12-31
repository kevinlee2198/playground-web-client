import { loadingForPerson } from "@/components/playground/page-for";
import { Skeleton } from "@/components/ui/skeleton";
import { NewGamePage } from "@/features/game-page/form/new-game-page";
import { useTranslations } from "next-intl";

export default function PlayedGameLoading() {
  return loadingForPerson(<PlayedGameSkeleton />);
}

function PlayedGameSkeleton() {
  const t = useTranslations("common");

  return (
    <NewGamePage way="add">
      <div className="space-y-6" role="status" aria-label={t("pending.loading")}>
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-48 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    </NewGamePage>
  );
}
