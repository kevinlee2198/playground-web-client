"use client";

import { LoadError } from "@/components/playground/load-error";
import { useRouter } from "@/i18n/navigation";

export function PageLoadError({ headingId }: { headingId: string }) {
  const router = useRouter();

  return <LoadError headingId={headingId} onRetry={() => router.refresh()} />;
}
