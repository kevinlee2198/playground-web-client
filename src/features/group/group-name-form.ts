import type { Translator } from "@/i18n/translator";
import { z } from "zod";

export function groupNameSchema(t: Translator) {
  return z.string().trim().min(1, t("common.errors.required"));
}

export function nameRefused(t: Translator) {
  return <TMeta extends { errorMap: object }>(meta: TMeta) => ({
    ...meta,
    errorMap: { ...meta.errorMap, onSubmit: [{ message: t("game.answers.bring.checkName") }] },
  });
}
