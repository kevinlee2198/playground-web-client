import { TypographyMuted } from "@/components/ui/typography";
import { useTranslations } from "next-intl";
import { AddressSelect } from "./address-select";

const ALL = "";

export function DivisionSelect({ divisions }: { divisions: { id: string; name: string }[] }) {
  const t = useTranslations();
  const label = t("leagues.divisions.label");

  return (
    <div className="mt-2 flex items-center gap-2">
      <span aria-hidden="true">
        <TypographyMuted as="span">{label}</TypographyMuted>
      </span>
      <AddressSelect
        param="division"
        label={label}
        choices={[
          { id: ALL, name: t("common.labels.all") },
          ...divisions.map(({ id, name }) => ({ id, name })),
        ]}
        shownId={ALL}
      />
    </div>
  );
}
