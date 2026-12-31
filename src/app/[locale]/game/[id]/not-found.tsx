import { buttonVariants } from "@/components/ui/button-variants";
import { TypographyH1 } from "@/components/ui/typography";
import { Link } from "@/i18n/navigation";
import { useTranslations } from "next-intl";
import type { JSX } from "react";

export default function GameNotFound(): JSX.Element {
  const t = useTranslations();

  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center px-4">
      <TypographyH1 className="mb-6 text-3xl">{t("common.errors.notAvailable")}</TypographyH1>
      <Link href="/" className={buttonVariants()}>
        {t("common.actions.returnHome")}
      </Link>
    </div>
  );
}
