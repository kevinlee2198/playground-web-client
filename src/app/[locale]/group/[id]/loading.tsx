import { loadingForPerson } from "@/components/playground/page-for";
import { Skeleton } from "@/components/ui/skeleton";
import { GroupPartSkeleton } from "@/features/group/group-part-skeleton";

export default function GroupLoading() {
  return loadingForPerson(
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 lg:px-8">
      <Skeleton className="h-9 w-56" />
      <Skeleton className="mt-2 mb-6 h-5 w-32" />
      <Skeleton className="mb-6 h-9 w-full max-w-md" />
      <GroupPartSkeleton />
    </div>,
  );
}
