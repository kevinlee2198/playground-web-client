"use client";

import { ChoiceCardRadioGroup } from "@/components/playground/choice-card-radio-group";
import { Button } from "@/components/ui/button";
import { DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { FormTextareaField } from "@/components/ui/form-field";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { TypographyMuted, TypographyP } from "@/components/ui/typography";
import { ReportReason } from "@/graphql/enums.generated";
import type { ReportSubjectInput } from "@/graphql/inputs.generated";
import type { useChange } from "@/hooks/use-change";
import type { Translator } from "@/i18n/translator";
import { NOTE_MAX_LENGTH } from "@/lib/constants";
import { useForm } from "@tanstack/react-form";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { z } from "zod";
import { report } from "./actions";

function noteTooLong(t: Translator) {
  return t("common.errors.tooLong", { max: NOTE_MAX_LENGTH });
}

function reportSchema(t: Translator) {
  return z.object({
    reason: z
      .enum(ReportReason)
      .nullable()
      .refine((reason) => reason !== null, t("common.errors.required")),
    note: z.string().trim().max(NOTE_MAX_LENGTH, noteTooLong(t)),
  });
}

export interface Reported {
  thing: "person" | "game" | "message" | "picture" | "video" | "link";
  subject: ReportSubjectInput;
  shareToken?: string | null;
}

interface ReportFormProps {
  change: ReturnType<typeof useChange>;
  reported: Reported;
  isChatOfTwo?: boolean;
  onSent: () => void;
  onRefused: () => void;
  onCancel: () => void;
}

export function ReportForm({
  change: [isSending, send],
  reported: { thing, subject, shareToken },
  isChatOfTwo,
  onSent,
  onRefused,
  onCancel,
}: ReportFormProps) {
  const t = useTranslations();
  const [requestId] = useState(() => crypto.randomUUID());
  const formRef = useRef<HTMLFormElement>(null);

  const form = useForm({
    defaultValues: { reason: null as ReportReason | null, note: "" },
    validators: { onSubmit: reportSchema(t) },
    onSubmitInvalid: ({ value }) => {
      const missed = value.reason ? "textarea" : "[role=radio]";
      formRef.current?.querySelector<HTMLElement>(missed)?.focus();
    },
    onSubmit: ({ value: { reason, note } }) => {
      if (!reason) return;
      send(
        (owner) =>
          report(owner, {
            requestId,
            subject,
            shareToken,
            reason,
            note: note.trim() || undefined,
          }),
        {
          worked: onSent,
          input: () => toast.add({ title: noteTooLong(t), type: "error" }),
          readAgain: onRefused,
        },
      );
    },
  });

  const whatHappens = [
    t(thing === "message" ? "report.whatWeSee.message" : "report.whatWeSee.other"),
    t("report.notTold"),
    ...(isChatOfTwo ? [t("report.mayGuess")] : []),
  ];

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
      className="flex flex-col gap-5"
    >
      <form.Field name="reason">
        {(field) => (
          <div>
            <ChoiceCardRadioGroup
              legend={t("report.reason.label")}
              options={Object.values(ReportReason).map((reason) => ({
                value: reason,
                title: t(`report.reason.${reason}`),
                description:
                  reason === ReportReason.OTHER ? t("report.reason.otherExamples") : undefined,
              }))}
              value={field.state.value}
              onChange={field.handleChange}
              disabled={isSending}
              error={field.state.meta.errors[0]?.message}
            />
            <div role="status">
              {field.state.value === ReportReason.DANGER ? (
                <TypographyP className="mt-3 font-medium">{t("report.emergency")}</TypographyP>
              ) : null}
            </div>
          </div>
        )}
      </form.Field>

      <form.Field name="note">
        {(field) => (
          <FormTextareaField
            field={field}
            label={t("report.note")}
            readOnly={isSending}
            rows={3}
          />
        )}
      </form.Field>

      <DialogDescription>{whatHappens.join(" ")}</DialogDescription>
      {thing === "game" ? <TypographyMuted>{t("report.askOrganizer")}</TypographyMuted> : null}

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel} disabled={isSending}>
          {t("common.actions.cancel")}
        </Button>
        <Button type="submit" disabled={isSending} focusableWhenDisabled>
          {isSending ? <Spinner data-icon="inline-start" /> : null}
          {t("common.actions.send")}
        </Button>
      </DialogFooter>
    </form>
  );
}
