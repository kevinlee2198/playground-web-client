import { pageFor } from "@/components/playground/page-for";
import { searchUsers } from "@/components/search/actions";
import { SearchError } from "@/components/search/search-error";
import { SearchForm } from "@/components/search/search-form";
import { SearchResultsList } from "@/components/search/search-results-list";
import type { Viewer } from "@/lib/graphql/access-token";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

export const metadata: Metadata = {
  title: "Search | Playground",
  description: "Search for users on Playground",
};

interface PageProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default function SearchPage({ searchParams }: PageProps) {
  return pageFor("anyone", (viewer) => renderSearch(searchParams, viewer));
}

async function renderSearch(searchParams: PageProps["searchParams"], viewer: Viewer | null) {
  const queryParams = await searchParams;
  const t = await getTranslations("search");

  const q = typeof queryParams.q === "string" ? queryParams.q.trim() : "";

  const initialResult = q ? await searchUsers(q, 20) : null;

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <h1 className="mb-6 text-3xl font-bold tracking-tight">{t("title")}</h1>
      <SearchForm query={q}>
        {initialResult?.success && (
          <SearchResultsList
            key={q}
            query={q}
            initialEdges={initialResult.edges ?? []}
            initialPageInfo={initialResult.pageInfo}
            isAuthenticated={viewer !== null}
          />
        )}
        {initialResult?.success === false && <SearchError />}
      </SearchForm>
    </main>
  );
}
