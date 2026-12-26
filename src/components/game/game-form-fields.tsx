import { SportType } from "@/graphql/enums.generated";
import { getFormats, type SportFormat } from "@/lib/constants";
import type { Translator } from "@/i18n/translator";
import { flushSync } from "react-dom";
import { z } from "zod";

function numberFields(t: Translator) {
  const number = z
    .custom<number>((value) => Number.isInteger(value) && Number(value) > 0, {
      error: t("common.errors.positiveNumber"),
      abort: false,
    })
    .optional();
  return {
    periods: number,
    innings: number,
    pointsPerSet: number,
    pointsPerFinalSet: number,
  };
}

export function createGameFormSchema(t: Translator) {
  const schema = z
    .object({
      ...numberFields(t),
      sportType: z.enum(SportType, t("game.form.selectSport")),
      format: z.custom<SportFormat>(),
    })
    .refine(
      ({ sportType, format }) => {
        const formats = getFormats(sportType);
        return formats.length === 0 || formats.includes(format);
      },
      { error: t("game.form.selectFormat"), path: ["format"] },
    );
  return z.any().pipe(schema);
}

export function updateGameFormSchema(t: Translator) {
  return z.any().pipe(z.object(numberFields(t)));
}

export function scrollToComplaint(complaint: Element | null) {
  complaint?.scrollIntoView({ block: "center" });
}

export function showFirstComplaint(
  form: HTMLFormElement | null,
  openAdvancedOptions: () => void,
) {
  if (form?.querySelector("[hidden] [aria-invalid=true]")) flushSync(openAdvancedOptions);
  const control = form?.querySelector<HTMLElement>("[aria-invalid=true]");
  if (!control) return;
  control.focus({ preventScroll: true });
  scrollToComplaint(control.closest("[data-slot=field]"));
}
