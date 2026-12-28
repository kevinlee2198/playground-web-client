"use client";

import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import type { UpdateUserInput } from "@/graphql/inputs.generated";
import { useChange } from "@/hooks/use-change";
import { cn } from "@/lib/utils";
import { Pencil } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  type ChangeEvent,
  type ReactNode,
  type SubmitEvent,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { updateUser } from "./actions";

interface TextFieldProps {
  value: string;
  onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => void;
  readOnly: boolean;
  autoFocus: boolean;
  "aria-label": string;
  "aria-invalid": true | undefined;
  "aria-describedby": string | undefined;
}

interface Draft {
  openedWith: string;
  text: string;
  isInvalid: boolean;
  wasSent: boolean;
}

interface EditableTextProps {
  stored: string;
  label: string;
  savedMessage: string;
  invalidMessage: string;
  isValid: (text: string) => boolean;
  inputOf: (text: string) => UpdateUserInput;
  renderField: (props: TextFieldProps) => ReactNode;
  className?: string;
  children: ReactNode;
}

export function EditableText({
  stored,
  label,
  savedMessage,
  invalidMessage,
  isValid,
  inputOf,
  renderField,
  className,
  children,
}: EditableTextProps) {
  const t = useTranslations("common");
  const [isSaving, send] = useChange();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const editButtonRef = useRef<HTMLButtonElement>(null);
  const wasEditing = useRef(false);
  const invalidMessageId = useId();
  const isEditing = draft !== null;

  useEffect(() => {
    const hasClosed = wasEditing.current && !isEditing;
    wasEditing.current = isEditing;
    if (hasClosed && document.activeElement === document.body) editButtonRef.current?.focus();
  }, [isEditing]);

  function open() {
    setDraft({ openedWith: stored, text: stored, isInvalid: false, wasSent: false });
    setAnnouncement("");
  }

  function close() {
    setDraft(null);
  }

  function save(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft) return;

    const text = draft.text.trim();
    const isUnchanged = draft.text === draft.openedWith || text === draft.openedWith;
    if (isUnchanged && !draft.wasSent) return close();
    if (!isValid(text)) {
      setDraft({ ...draft, isInvalid: true });
      event.currentTarget.querySelector<HTMLElement>("input, textarea")?.focus();
      return;
    }

    setDraft({ ...draft, wasSent: true });
    send((owner) => updateUser(owner, inputOf(text)), {
      worked: () => {
        close();
        setAnnouncement(savedMessage);
      },
    });
  }

  return (
    <div className="relative">
      <span role="status" className="sr-only">
        {announcement}
      </span>

      {draft ? (
        <form
          onSubmit={save}
          onKeyDown={(event) => {
            if (event.key === "Escape" && !isSaving) close();
          }}
          className="flex flex-col gap-2"
        >
          {renderField({
            value: draft.text,
            onChange: (event) =>
              setDraft({ ...draft, text: event.target.value, isInvalid: false }),
            readOnly: isSaving,
            autoFocus: true,
            "aria-label": label,
            "aria-invalid": draft.isInvalid || undefined,
            "aria-describedby": draft.isInvalid ? invalidMessageId : undefined,
          })}
          {draft.isInvalid ? <FieldError id={invalidMessageId}>{invalidMessage}</FieldError> : null}
          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={isSaving} focusableWhenDisabled>
              {isSaving ? (
                <>
                  <Spinner data-icon="inline-start" />
                  {t("pending.saving")}
                </>
              ) : (
                t("actions.save")
              )}
            </Button>
            <Button size="sm" variant="outline" onClick={close} disabled={isSaving}>
              {t("actions.cancel")}
            </Button>
          </div>
        </form>
      ) : (
        <button
          ref={editButtonRef}
          onClick={open}
          className={cn(
            "group flex min-h-[44px] min-w-[44px] cursor-pointer items-center gap-2 rounded-md text-left",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
            className,
          )}
          aria-label={label}
          type="button"
        >
          {children}
          <Pencil className="h-4 w-4 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
        </button>
      )}
    </div>
  );
}
