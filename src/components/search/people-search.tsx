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
      </div>
      {searchedText ? (
        <>
          {search.hasError ? <SearchError /> : null}
          {foundNobody ? (
            <TypographyMuted className="py-2 text-center">{t("noResults")}</TypographyMuted>
          ) : null}
          {people.length > 0 ? (
            <ScrollArea className="max-h-[200px]">
              <div className="space-y-1">{people.map(renderPerson)}</div>
            </ScrollArea>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
