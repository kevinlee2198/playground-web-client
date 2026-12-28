import { TypographyMuted, TypographySmall } from "@/components/ui/typography";
import { searchHref, userHref, type SearchBox } from "@/features/search/use-search-box";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { Autocomplete } from "@base-ui/react/autocomplete";
import { Clock } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { SearchSkeletons } from "./search-skeletons";

interface SearchOptionProps {
  href: string;
  onNavigate: () => void;
  className: string;
  children: ReactNode;
}

function SearchOption({ href, onNavigate, className, children }: SearchOptionProps) {
  return (
    <Autocomplete.Item
      value={href}
      render={<Link href={href} onNavigate={onNavigate} />}
      tabIndex={-1}
      className={cn(
        "flex px-4 outline-none transition-colors hover:bg-muted data-highlighted:bg-muted",
        className,
      )}
    >
      {children}
    </Autocomplete.Item>
  );
}

function SearchStatus({ box }: { box: SearchBox }) {
  const t = useTranslations("search");
  const tCommon = useTranslations("common");

  if (!box.searchedText) return null;
  if (box.isPending) {
    return <TypographyMuted className="sr-only">{tCommon("pending.searching")}</TypographyMuted>;
  }
  if (box.hasError) {
    return (
      <TypographyMuted className="px-4 py-3 text-destructive">
        {tCommon("outcomes.failed")}
      </TypographyMuted>
    );
  }
  if (box.results.length > 0) {
    return <TypographyMuted className="sr-only">{t("results")}</TypographyMuted>;
  }
  return (
    <div className="px-4 py-4 text-center">
      <TypographyMuted>{t("noResultsFor", { query: box.searchedText })}</TypographyMuted>
      <TypographyMuted className="mt-1">{t("trySomethingElse")}</TypographyMuted>
    </div>
  );
}

export function SearchList({ box }: { box: SearchBox }) {
  const t = useTranslations("search");

  return (
    <>
      <Autocomplete.Status>
        <SearchStatus box={box} />
      </Autocomplete.Status>

      {box.isPending && (
        <div aria-hidden="true">
          <SearchSkeletons />
        </div>
      )}

      {box.recentToShow.length > 0 && (
        <>
          <div className="flex items-center justify-between px-4 py-2 max-lg:py-0">
            <TypographyMuted className="text-xs font-medium uppercase tracking-wide">
              {t("recent")}
            </TypographyMuted>
            <button
              type="button"
              onClick={box.clearRecent}
              className="text-xs text-primary hover:underline max-lg:min-h-11 max-lg:min-w-11"
            >
              {t("clearAll")}
            </button>
          </div>
          <Autocomplete.List aria-label={t("recent")} className="divide-y">
            {box.recentToShow.map((query) => (
              <SearchOption
                key={query}
                href={searchHref(query)}
                onNavigate={() => box.chooseRecent(query)}
                className="min-h-13 items-center gap-2"
              >
                <Clock className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                <TypographySmall className="min-w-0 wrap-anywhere">{query}</TypographySmall>
              </SearchOption>
            ))}
          </Autocomplete.List>
        </>
      )}

      {box.results.length > 0 && (
        <Autocomplete.List aria-label={t("results")} className="divide-y">
          {box.results.map(({ node }) => (
            <SearchOption
              key={node.id}
              href={userHref(node.username)}
              onNavigate={box.chooseResult}
              className="flex-col py-2.5"
            >
              <TypographySmall as="span" className="truncate leading-5">
                {node.displayName}
              </TypographySmall>
              <TypographyMuted as="span" className="truncate text-xs">
                @{node.username}
              </TypographyMuted>
            </SearchOption>
          ))}
          <SearchOption
            href={searchHref(box.searchedText)}
            onNavigate={box.chooseResult}
            className="items-center justify-center py-2.5 max-lg:min-h-11"
          >
            <TypographySmall as="span" className="leading-5 text-primary">
              {t("viewAllResults")}
            </TypographySmall>
          </SearchOption>
        </Autocomplete.List>
      )}
    </>
  );
}
