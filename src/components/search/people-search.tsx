import { SearchError } from "@/components/search/search-error";
import type { UserSearchResultFragment } from "@/components/search/user-search-result.generated";
import { LoadingStatus } from "@/components/ui/loading-status";
import { ScrollArea } from "@/components/ui/scroll-area";
import { TypographyMuted } from "@/components/ui/typography";
import type { useSearchResults } from "@/hooks/use-search-results";
import { useTranslations } from "next-intl";

interface PeopleSearchProps {
  text: string;
  search: ReturnType<typeof useSearchResults>;
  renderPerson: (user: UserSearchResultFragment) => React.ReactNode;
  children: React.ReactNode;
}

export function PeopleSearch({ text, search, renderPerson, children }: PeopleSearchProps) {
  const t = useTranslations("search");
  const tCommon = useTranslations("common");
  const searchedText = text.trim();
  const people = search.results.map(({ node }) => node);
  const foundNobody =
    !search.isPending &&
    !search.hasError &&
    people.length === 0 &&
    search.debouncedValue === searchedText;

  return (
    <div className="space-y-2">
      <div>
        {children}
        <LoadingStatus
          loading={searchedText !== "" && search.isPending}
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
          {search.hasError ? <SearchError /> : null}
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
