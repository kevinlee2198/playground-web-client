"use client";

import { LoadError } from "@/components/playground/load-error";
import { useRouter } from "@/i18n/navigation";
import { useSearchParams } from "next/navigation";
import { useTransition } from "react";

interface PageLoadErrorProps {
  headingId: string;
  changesWith?: string;
}

export function PageLoadError({ headingId, changesWith }: PageLoadErrorProps) {
  const router = useRouter();
  const address = useSearchParams();
  const [isPending, startTransition] = useTransition();

  return (
    <LoadError
      key={changesWith ?? String(address)}
      headingId={headingId}
      onRetry={() => startTransition(() => router.refresh())}
      isLoading={isPending}
      failure="failed"
    />
  );
}
