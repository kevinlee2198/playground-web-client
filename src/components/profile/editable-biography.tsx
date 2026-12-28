"use client";

import { Textarea } from "@/components/ui/textarea";
import { BIOGRAPHY_MAX_LENGTH } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { useFormatter, useTranslations } from "next-intl";
import { EditableText } from "./editable-text";

function fits(biography: string) {
  return biography.length <= BIOGRAPHY_MAX_LENGTH;
}

function saveOnModifiedEnter(event: React.KeyboardEvent<HTMLTextAreaElement>) {
  if (event.key !== "Enter" || !(event.ctrlKey || event.metaKey)) return;
  event.preventDefault();
  event.currentTarget.form?.requestSubmit();
}

export function EditableBiography({ biography }: { biography: string | null }) {
  const t = useTranslations("profile.biography");
  const tCommon = useTranslations("common");
  const format = useFormatter();

  return (
    <EditableText
      stored={biography ?? ""}
      label={t("editLabel")}
      savedMessage={t("saved")}
      invalidMessage={tCommon("errors.tooLong", { max: BIOGRAPHY_MAX_LENGTH })}
      isValid={fits}
      inputOf={(text) => ({ biography: text || null })}
      renderField={(field) => {
        const text = field.value.trim();
        return (
          <>
            <Textarea
              {...field}
              onKeyDown={saveOnModifiedEnter}
              className="resize-none"
              rows={4}
            />
            <p className={cn("text-sm", fits(text) ? "text-muted-foreground" : "text-destructive")}>
              {t("characterCount", {
                count: format.number(text.length),
                max: format.number(BIOGRAPHY_MAX_LENGTH),
              })}
            </p>
          </>
        );
      }}
      className="w-full items-start [&>svg]:mt-0.5"
    >
      {biography ? (
        <p className="leading-7 text-sm wrap-anywhere">{biography}</p>
      ) : (
        <p className="text-muted-foreground text-sm italic">{t("placeholder")}</p>
      )}
    </EditableText>
  );
}
