import { SearchUsersDocument } from "@/app/api/read/search-users/search-users.generated";
import { pageFor } from "@/components/playground/page-for";
import { PageLoadError } from "@/components/playground/page-load-error";
import { SearchForm } from "@/components/search/search-form";
import { SearchResultsList } from "@/components/search/search-results-list";
import type { Viewer } from "@/lib/graphql/access-token";
import { readFor } from "@/lib/graphql/read-for";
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

  const result = q
    ? await readFor(
        "anyone",
        SearchUsersDocument,
        { input: { query: q }, first: 20 },
        ({ searchUsers }) => searchUsers,
      )
    : null;

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <h1 id="search-heading" className="mb-6 text-3xl font-bold tracking-tight">
        {t("title")}
      </h1>
      <SearchForm query={q}>
        {result?.kind === "loaded" && (
          <SearchResultsList
            key={q}
            headingId="search-heading"
            query={q}
            firstPage={result.data}
            isAuthenticated={viewer !== null}
          />
        )}
        {result && result.kind !== "loaded" && <PageLoadError headingId="search-heading" />}
      </SearchForm>
    </main>
  );
}
