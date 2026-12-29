import { LoadError } from "@/components/playground/load-error";
import type { UserSearchResultFragment } from "@/features/search/user-search-result.generated";
import { LoadingStatus } from "@/components/ui/loading-status";
import { ScrollArea } from "@/components/ui/scroll-area";
import { TypographyMuted } from "@/components/ui/typography";
import type { useSearchResults } from "@/features/search/use-search-results";
import { useTranslations } from "next-intl";
import { useId } from "react";

interface PeopleSearchProps {
  text: string;
  search: ReturnType<typeof useSearchResults>;
  renderPerson: (user: UserSearchResultFragment) => React.ReactNode;
  children: React.ReactNode;
}

export function PeopleSearch({ text, search, renderPerson, children }: PeopleSearchProps) {
  const t = useTranslations("search");
  const tCommon = useTranslations("common");
  const searchId = useId();
  const searchedText = text.trim();
  const people = search.results.map(({ node }) => node);
  const foundNobody =
    !search.isPending &&
    search.failure === null &&
    people.length === 0 &&
    search.debouncedValue === searchedText;

  return (
    <div id={searchId} className="space-y-2">
      <div>
        {children}
        <LoadingStatus
          loading={searchedText !== "" && search.isPending && search.failure === null}
          label={tCommon("pending.searching")}
          className="mt-2 py-2"
        />
        <div aria-live="polite">
          {searchedText && foundNobody ? (
            <TypographyMuted className="mt-2 py-2 text-center">{t("noResults")}</TypographyMuted>
          ) : null}
          {searchedText && people.length > 0 ? (
            <TypographyMuted className="sr-only">{t("results")}</TypographyMuted>
          ) : null}
        </div>
      </div>
      {searchedText ? (
        <>
          {search.failure ? (
            <LoadError
              headingId={searchId}
              onRetry={search.searchAgain}
              isLoading={search.isPending}
              failure={search.failure}
            />
          ) : null}
          {people.length > 0 ? (
            <ScrollArea className="max-h-[200px]">
              <ul aria-label={t("results")} className="space-y-1">
                {people.map((user) => (
                  <li key={user.id}>{renderPerson(user)}</li>
                ))}
              </ul>
            </ScrollArea>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
