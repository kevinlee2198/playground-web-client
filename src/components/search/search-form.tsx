"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LoadingStatus } from "@/components/ui/loading-status";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { useRouter } from "@/i18n/navigation";
import { Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, useTransition, type FormEvent, type ReactNode } from "react";

interface SearchFormProps {
  query: string;
  children: ReactNode;
}

export function SearchForm({ query, children }: SearchFormProps) {
  const t = useTranslations("search");
  const tCommon = useTranslations("common");
  const router = useRouter();

  const [text, setText] = useState(query);
  const [shownQuery, setShownQuery] = useState(query);
  const [submittedQuery, setSubmittedQuery] = useState<string | null>(null);
  const [isSearching, startSearch] = useTransition();

  if (query !== shownQuery) {
    setShownQuery(query);
    setSubmittedQuery(null);
    if (query !== submittedQuery) setText(query);
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const textInBox = String(new FormData(e.currentTarget).get("q"));
    const trimmed = textInBox.trim();
    if (!trimmed) return;

    setText(textInBox);
    setSubmittedQuery(trimmed);
    startSearch(() =>
      trimmed === query
        ? router.refresh()
        : router.replace(`/search?q=${encodeURIComponent(trimmed)}`),
    );
  }

  return (
    <div>
      <form onSubmit={handleSubmit} className="mb-8 flex gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            name="q"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={t("placeholder")}
            aria-label={t("placeholder")}
            className="pl-9"
          />
        </div>
        <Button type="submit" disabled={isSearching} focusableWhenDisabled>
          {isSearching && <Spinner data-icon="inline-start" />}
          {t("submit")}
        </Button>
      </form>

      <LoadingStatus
        loading={isSearching}
        label={tCommon("pending.searching")}
        className="sr-only"
      />
      {isSearching ? (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div
              key={i}
              className="flex flex-col space-y-2 rounded-lg border px-4 py-3"
            >
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-3 w-24" />
            </div>
          ))}
        </div>
      ) : (
        children
      )}
    </div>
  );
}
