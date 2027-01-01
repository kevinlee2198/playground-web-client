"use client";

import { TypographyH2 } from "@/components/ui/typography";
import { focusPageTitle } from "@/lib/focus-heading";
import { useTranslations } from "next-intl";
import { type ReactNode, useLayoutEffect, useRef } from "react";

export const NEXT_GAMES_ID = "next-games";

export function NextGamesSection({ children }: { children: ReactNode }) {
  const t = useTranslations("home");
  const sectionRef = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const section = sectionRef.current;
    return () => {
      if (section?.contains(document.activeElement)) focusPageTitle();
    };
  }, []);

  return (
    <section ref={sectionRef} aria-labelledby={NEXT_GAMES_ID} className="space-y-3">
      <TypographyH2 id={NEXT_GAMES_ID} className="border-b-0 pb-0 text-xl">
        {t("nextGames")}
      </TypographyH2>
      {children}
    </section>
  );
}
