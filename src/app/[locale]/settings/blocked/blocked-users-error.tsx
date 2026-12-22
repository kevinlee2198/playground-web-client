"use client";

import { LoadError } from "@/components/profile/load-error";
import { useRouter } from "@/i18n/navigation";

export function BlockedUsersError({ headingId }: { headingId: string }) {
  const router = useRouter();

  return <LoadError headingId={headingId} onRetry={() => router.refresh()} />;
}
