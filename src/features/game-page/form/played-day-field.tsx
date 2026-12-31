import { FormDayField } from "@/components/ui/form-field";
import { useNowByMinute } from "@/hooks/use-now-by-minute";
import { deviceTimeZone } from "@/hooks/use-viewer-time-zone";
import { localDateTimeIn } from "@/lib/game-date";
import type { AnyFieldApi } from "@tanstack/react-form";
import { useTranslations } from "next-intl";

const MAX_AGE_YEARS = 2;

export function useToday(): string {
  return localDateTimeIn(useNowByMinute(), deviceTimeZone()).slice(0, 10);
}

interface PlayedDayFieldProps {
  field: AnyFieldApi;
  readOnly: boolean;
}

export function PlayedDayField({ field, readOnly }: PlayedDayFieldProps) {
  const t = useTranslations("game.played");
  const latest = new Date(`${useToday()}T12:00`);
  const earliest = new Date(latest);
  earliest.setFullYear(latest.getFullYear() - MAX_AGE_YEARS);

  return (
    <FormDayField
      field={field}
      label={t("when")}
      required
      readOnly={readOnly}
      earliest={earliest}
      latest={latest}
    />
  );
}
