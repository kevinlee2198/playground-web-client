import { SeasonPartSkeleton } from "@/features/league/season-part-skeleton";
import { Skeleton } from "@/components/ui/skeleton";

export default function TeamLoading() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 lg:px-8">
      <Skeleton className="h-9 w-56" />
      <Skeleton className="mt-2 h-5 w-48" />
      <Skeleton className="mt-2 mb-6 h-5 w-40" />
      <SeasonPartSkeleton />
    </div>
  );
}
