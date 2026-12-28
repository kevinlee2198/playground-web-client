"use client";

import { PageLoadError } from "@/components/playground/page-load-error";
import { TypographyH1 } from "@/components/ui/typography";
import { focusPageTitle } from "@/lib/focus-heading";
import { isFocusLost } from "@/lib/focused-control";
import { useTranslations } from "next-intl";
import { useLayoutEffect, useRef } from "react";

function focusTitleIfLost() {
  if (isFocusLost()) focusPageTitle();
}

export function PageNotLoaded() {
  const t = useTranslations("common");
  const sectionRef = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const section = sectionRef.current;
    return () => {
      if (section?.contains(document.activeElement)) queueMicrotask(focusTitleIfLost);
    };
  }, []);

  return (
    <section
      ref={sectionRef}
      aria-labelledby="page-not-loaded"
      className="mx-auto max-w-2xl px-4 py-8"
    >
      <TypographyH1 id="page-not-loaded" className="text-3xl">
        {t("errors.pageNotLoaded")}
      </TypographyH1>
      <PageLoadError headingId="page-not-loaded" />
    </section>
  );
}
