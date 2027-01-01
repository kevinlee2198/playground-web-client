"use client";

import { TypographyH1 } from "@/components/ui/typography";
import { BackButton } from "@/features/game-page/back-button";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import type { ReactNode } from "react";

const WAYS = [
  { name: "plan", href: "/game" },
  { name: "add", href: "/game/played" },
] as const;

interface NewGamePageProps {
  way: (typeof WAYS)[number]["name"];
  children: ReactNode;
}

export function NewGamePage({ way, children }: NewGamePageProps) {
  const t = useTranslations("game");
  const asked = useSearchParams();
  const kept = new URLSearchParams(
    ["venue", "group"].flatMap((name) => {
      const value = asked.get(name);
      return value ? [[name, value]] : [];
    }),
  );

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <div className="mb-6">
        <BackButton label={t("detail.backToGames")} />
      </div>
      <TypographyH1 className="mb-6">{t("actions.create")}</TypographyH1>
      <nav
        aria-label={t("played.planOrPlayed")}
        className="mb-8 grid grid-cols-2 rounded-lg bg-muted p-1"
      >
        {WAYS.map(({ name, href }) => (
          <Link
            key={name}
            href={kept.size > 0 ? `${href}?${kept}` : href}
            replace
            aria-current={name === way ? "page" : undefined}
            className={cn(
              "flex min-h-11 items-center justify-center rounded-md px-2 text-center text-sm font-medium transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
              name === way
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {t(`played.${name}`)}
          </Link>
        ))}
      </nav>
      {children}
    </div>
  );
}
