import { Skeleton } from "@/components/ui/skeleton";
import { GameCardSkeleton } from "@/features/game/game-card-skeleton";

export function VenueGamesSkeleton() {
  return (
    <div>
      <Skeleton className="mb-4 h-7 w-40" />
      <div className="grid gap-6 sm:grid-cols-2">
        {[0, 1, 2, 3].map((i) => (
          <GameCardSkeleton key={i} />
        ))}
      </div>
    </div>
  );
}
