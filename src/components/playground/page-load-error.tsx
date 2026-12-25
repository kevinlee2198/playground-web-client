"use client";

import { LoadError } from "@/components/playground/load-error";
import { useRouter } from "@/i18n/navigation";
import { useTransition } from "react";

export function PageLoadError({ headingId }: { headingId: string }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  return (
    <LoadError
      headingId={headingId}
      onRetry={() => startTransition(() => router.refresh())}
      isLoading={isPending}
      failure="failed"
    />
  );
}
