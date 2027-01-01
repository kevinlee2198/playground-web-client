import { useTranslations } from "next-intl";
import { AddressSelect } from "./address-select";

interface SeasonSelectProps {
  seasons: { id: string; name: string }[];
  seasonId: string;
}

export function SeasonSelect({ seasons, seasonId }: SeasonSelectProps) {
  const t = useTranslations("leagues");

  return (
    <AddressSelect
      param="season"
      clears={{ when: null, division: null }}
      label={t("season")}
      choices={seasons.map(({ id, name }) => ({ id, name }))}
      shownId={seasonId}
    />
  );
}
