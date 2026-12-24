import { useTranslations } from "next-intl";

export function SearchError() {
  const t = useTranslations("common");

  return (
    <div
      role="alert"
      className="mb-4 rounded-md border border-destructive/50 bg-destructive/10 px-4 py-3 text-sm text-destructive"
    >
      {t("outcomes.failed")}
    </div>
  );
}
