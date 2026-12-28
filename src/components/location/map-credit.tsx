"use client";

import { TypographyMuted } from "@/components/ui/typography";
import { cn } from "@/lib/utils";
import { useTranslations } from "next-intl";

function CreditLink({ href, children }: { href: string; children: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="rounded py-2 underline underline-offset-2 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {children}
    </a>
  );
}

export function MapCredit({ className }: { className?: string }) {
  const t = useTranslations();

  return (
    <TypographyMuted className={cn("flex flex-wrap gap-x-1.5 text-xs", className)}>
      <CreditLink href="https://www.openstreetmap.org/copyright">{t("location.credit")}</CreditLink>
      <span aria-hidden="true" className="py-2">·</span>
      <CreditLink href="https://www.geoapify.com/">{t("location.poweredBy")}</CreditLink>
    </TypographyMuted>
  );
}
