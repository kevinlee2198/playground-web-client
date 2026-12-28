import { SeasonPartSkeleton } from "@/components/league/season-part-skeleton";
import { Skeleton } from "@/components/ui/skeleton";

export default function LeagueLoading() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 lg:px-8">
      <Skeleton className="h-9 w-56" />
      <Skeleton className="mt-2 mb-6 h-9 w-40" />
      <Skeleton className="mb-6 h-9 w-full max-w-md" />
      <SeasonPartSkeleton />
    </div>
  );
}
