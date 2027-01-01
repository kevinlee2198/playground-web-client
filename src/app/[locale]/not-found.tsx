import { FocusOnArrival } from "@/components/playground/arrival";
import { buttonVariants } from "@/components/ui/button-variants";
import { TypographyH1, TypographyMuted } from "@/components/ui/typography";
import { Link } from "@/i18n/navigation";
import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import type { JSX } from "react";

export const metadata: Metadata = { title: "Page not found | Playground" };

export default function LocaleNotFound(): JSX.Element {
  const t = useTranslations("common");

  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center px-4">
      <FocusOnArrival />
      <TypographyH1 className="mb-4">404</TypographyH1>
      <TypographyMuted className="mb-6">{t("errors.pageNotFound")}</TypographyMuted>
      <Link href="/" className={buttonVariants()}>
        {t("actions.returnHome")}
      </Link>
    </div>
  );
}
