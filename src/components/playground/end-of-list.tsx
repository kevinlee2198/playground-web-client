import { LoadError } from "@/components/playground/load-error";
import { LoadingStatus } from "@/components/ui/loading-status";
import { TypographyMuted } from "@/components/ui/typography";
import type { NextPages } from "@/hooks/use-next-pages";
import { useTranslations } from "next-intl";

interface EndOfListProps extends Omit<NextPages<unknown>, "edges"> {
  headingId: string;
  closingText?: string;
}

export function EndOfList({
  hasNextPage,
  isPending,
  failure,
  loadNextPage,
  endOfListRef,
  headingId,
  closingText,
}: EndOfListProps) {
  const t = useTranslations("common");

  return (
    <div
      ref={endOfListRef}
      className="mt-8 flex min-h-10 flex-col items-center justify-center"
    >
      <LoadingStatus
        loading={isPending && failure === null}
        label={t("pending.loading")}
        size="lg"
      />
      {failure !== null && (
        <LoadError
          headingId={headingId}
          onRetry={loadNextPage}
          isLoading={isPending}
          failure={failure}
        />
      )}
      {!hasNextPage && closingText && <TypographyMuted>{closingText}</TypographyMuted>}
    </div>
  );
}
