import { loadingForPerson } from "@/components/playground/page-for";
import { Skeleton } from "@/components/ui/skeleton";

export default function NewGroupLoading() {
  return loadingForPerson(
    <div className="mx-auto max-w-2xl space-y-4 px-4 py-8">
      <Skeleton className="mb-6 h-9 w-56" />
      <Skeleton className="h-16 w-full" />
      <Skeleton className="h-16 w-full" />
    </div>,
  );
}
