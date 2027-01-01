"use client";

import { FocusOnArrival } from "@/components/playground/arrival";
import { PageLoadError } from "@/components/playground/page-load-error";
import { TypographyH1 } from "@/components/ui/typography";
import { focusPageTitleIfLost } from "@/lib/focus-heading";
import { useTranslations } from "next-intl";
import { useLayoutEffect, useRef } from "react";

export function PageNotLoaded() {
  const t = useTranslations("common");
  const sectionRef = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const section = sectionRef.current;
    return () => {
      if (section?.contains(document.activeElement)) queueMicrotask(focusPageTitleIfLost);
    };
  }, []);

  return (
    <section
      ref={sectionRef}
      aria-labelledby="page-not-loaded"
      className="mx-auto max-w-2xl px-4 py-8"
    >
      <FocusOnArrival />
      <TypographyH1 id="page-not-loaded" className="text-3xl">
        {t("errors.pageNotLoaded")}
      </TypographyH1>
      <PageLoadError headingId="page-not-loaded" />
    </section>
  );
}
