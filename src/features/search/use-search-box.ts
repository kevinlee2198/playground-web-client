import { useRecentSearches } from "@/hooks/use-recent-searches";
import { useSearchResults } from "@/features/search/use-search-results";
import { getPathname, useRouter } from "@/i18n/navigation";
import type { Autocomplete } from "@base-ui/react/autocomplete";
import { useLocale } from "next-intl";
import { useLayoutEffect, useState, type FormEvent, type RefObject } from "react";

export type SearchBox = ReturnType<typeof useSearchBox>;

export function searchHref(query: string) {
  return `/search?q=${encodeURIComponent(query)}`;
}

export function userHref(username: string) {
  return `/user/${username}`;
}

export function useSearchBox(boxRef: RefObject<HTMLInputElement | null>, onLeave: () => void) {
  const locale = useLocale();
  const router = useRouter();
  const [text, setText] = useState("");
  const { recentSearches, addSearch, clearSearches } = useRecentSearches();
  const { debouncedValue, results, failure, isPending } = useSearchResults(text, 5);

  const recentToShow = debouncedValue ? [] : recentSearches;
  const optionHrefs =
    results.length > 0
      ? [...results.map(({ node }) => userHref(node.username)), searchHref(debouncedValue)]
      : recentToShow.map(searchHref);

  useLayoutEffect(() => {
    if (boxRef.current) setText(boxRef.current.value);
  }, [boxRef]);

  function changeText(value: string, { reason }: Autocomplete.Root.ChangeEventDetails) {
    if (reason === "escape-key") onLeave();
    else setText(value);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = String(new FormData(event.currentTarget).get("q")).trim();
    if (!query) return;
    addSearch(query);
    router.push(searchHref(query));
    onLeave();
  }

  function chooseRecent(query: string) {
    setText(query);
    addSearch(query);
    onLeave();
  }

  function chooseResult() {
    addSearch(text);
    onLeave();
  }

  function clearRecent() {
    clearSearches();
    boxRef.current?.focus();
  }

  return {
    rootProps: {
      name: "q",
      value: text,
      onValueChange: changeText,
      filter: null,
      highlightItemOnHover: false,
    },
    formProps: { action: getPathname({ href: "/search", locale }), onSubmit: submit },
    searchedText: debouncedValue,
    results,
    hasError: failure !== null,
    isPending,
    recentToShow,
    optionHrefs,
    chooseRecent,
    chooseResult,
    clearRecent,
  };
}
