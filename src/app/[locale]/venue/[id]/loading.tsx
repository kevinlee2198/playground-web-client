import { Skeleton } from "@/components/ui/skeleton";
import { VenueGamesSkeleton } from "@/features/venue/venue-games-skeleton";

export default function VenueLoading() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 lg:px-8">
      <Skeleton className="h-9 w-56" />
      <Skeleton className="mt-2 h-5 w-72 max-w-full" />
      <Skeleton className="mt-2 mb-8 h-6 w-40" />
      <VenueGamesSkeleton />
    </div>
  );
}
