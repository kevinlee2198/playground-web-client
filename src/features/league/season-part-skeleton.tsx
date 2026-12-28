import { Skeleton } from "@/components/ui/skeleton";

export function SeasonPartSkeleton() {
  return (
    <div className="space-y-2">
      <Skeleton className="h-7 w-48" />
      {[0, 1, 2, 3].map((i) => (
        <Skeleton key={i} className="h-20 w-full rounded-xl" />
      ))}
    </div>
  );
}
