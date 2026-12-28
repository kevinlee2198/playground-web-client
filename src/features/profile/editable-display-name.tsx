"use client";

import { Input } from "@/components/ui/input";
import { DISPLAY_NAME_MAX_LENGTH } from "@/lib/constants";
import { useTranslations } from "next-intl";
import { EditableText } from "./editable-text";

export function EditableDisplayName({ displayName }: { displayName: string }) {
  const t = useTranslations("profile.displayName");

  return (
    <EditableText
      stored={displayName}
      label={t("editLabel")}
      savedMessage={t("saved")}
      invalidMessage={t("invalid", { max: DISPLAY_NAME_MAX_LENGTH })}
      isValid={(name) => name !== "" && name.length <= DISPLAY_NAME_MAX_LENGTH}
      inputOf={(name) => ({ displayName: name })}
      renderField={(field) => (
        <Input {...field} className="text-3xl font-bold tracking-tight h-auto py-1 px-2" />
      )}
    >
      <h1 className="text-3xl font-bold tracking-tight wrap-anywhere">{displayName}</h1>
    </EditableText>
  );
}
