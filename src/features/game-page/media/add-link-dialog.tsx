"use client";

import {
  addGameMediaLink,
  resolveUrl,
} from "@/features/game-page/media/media-actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { toFieldErrors } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { TypographyMuted, TypographySmall } from "@/components/ui/typography";
import { useChange } from "@/hooks/use-change";
import { getMediaSiteName } from "@/lib/constants";
import { useForm } from "@tanstack/react-form";
import { Link as LinkIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useRef, useState } from "react";
import { z } from "zod";
import type { LinkPreviewFragment } from "./add-link-dialog.generated";

interface AddLinkDialogProps {
  gameId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  finalFocus: () => HTMLElement | null;
}

export function AddLinkDialog({
  gameId,
  open,
  onOpenChange,
  finalFocus,
}: AddLinkDialogProps) {
  const t = useTranslations("media");
  const tCommon = useTranslations("common");

  const [preview, setPreview] = useState<LinkPreviewFragment | null>(null);
  const [isLinkNotOpened, setIsLinkNotOpened] = useState(false);
  const urlInputRef = useRef<HTMLInputElement>(null);
  const [isPending, send] = useChange();

  const urlSchema = useMemo(
    () =>
      z.object({
        url: z.url({
          protocol: /^https$/,
          error: t("addLinkDialog.invalidUrl"),
        }),
      }),
    [t],
  );

  const form = useForm({
    defaultValues: {
      url: "",
    },
    validators: {
      onBlur: urlSchema,
    },
    onSubmit: ({ value }) => {
      handleResolve(value.url);
    },
  });

  function handleOpenChangeComplete(nextOpen: boolean): void {
    if (nextOpen) return;
    setPreview(null);
    setIsLinkNotOpened(false);
    form.reset();
  }

  function sayLinkNotOpened(): void {
    setIsLinkNotOpened(true);
    urlInputRef.current?.focus();
  }

  function handleResolve(url: string): void {
    setPreview(null);
    setIsLinkNotOpened(false);
    send((owner) => resolveUrl(owner, url, gameId), {
      worked: setPreview,
      input: sayLinkNotOpened,
    });
  }

  function handleAdd(): void {
    if (!preview) return;
    setIsLinkNotOpened(false);
    send((owner) => addGameMediaLink(owner, preview.resolvedUrl, gameId), {
      worked: () => onOpenChange(false),
      input: sayLinkNotOpened,
    });
  }

  const siteName = preview && getMediaSiteName(preview.source);

  return (
    <Dialog
      open={open}
      onOpenChange={isPending ? undefined : onOpenChange}
      onOpenChangeComplete={handleOpenChangeComplete}
      disablePointerDismissal
    >
      <DialogContent finalFocus={finalFocus}>
        <DialogHeader>
          <DialogTitle>{t("addLinkDialog.title")}</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              form.handleSubmit();
            }}
            className="space-y-2"
          >
            <form.Field name="url">
              {(field) => {
                const errors = isLinkNotOpened
                  ? [{ message: t("errors.linkNotOpened") }]
                  : toFieldErrors(field.state.meta.errors);
                const isInvalid = errors.length > 0 || undefined;
                const errorId = `${field.name}-error`;

                return (
                  <Field data-invalid={isInvalid}>
                    <FieldLabel htmlFor={field.name}>
                      {t("addLinkDialog.urlLabel")}
                    </FieldLabel>
                    <div className="flex gap-2">
                      <Input
                        ref={urlInputRef}
                        id={field.name}
                        name={field.name}
                        type="url"
                        value={field.state.value}
                        onBlur={field.handleBlur}
                        onChange={(e) => {
                          setIsLinkNotOpened(false);
                          field.handleChange(e.target.value);
                        }}
                        placeholder={t("addLinkDialog.urlPlaceholder")}
                        readOnly={isPending}
                        aria-invalid={isInvalid}
                        aria-describedby={isInvalid && errorId}
                        className="flex-1"
                      />
                      <Button
                        type="submit"
                        variant="outline"
                        disabled={isPending}
                        focusableWhenDisabled
                      >
                        {isPending && !preview ? (
                          <>
                            <Spinner data-icon="inline-start" />
                            {t("addLinkDialog.resolving")}
                          </>
                        ) : (
                          t("addLinkDialog.resolve")
                        )}
                      </Button>
                    </div>
                    <FieldError id={errorId} errors={errors} />
                  </Field>
                );
              }}
            </form.Field>
          </form>

          {preview && (
            <div className="space-y-2">
              <TypographySmall className="text-muted-foreground">
                {t("addLinkDialog.previewTitle")}
              </TypographySmall>
              <div className="rounded-lg border p-3">
                <div className="flex gap-3">
                  {preview.thumbnailUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element -- thumbnailUrl comes from user-supplied link preview metadata on arbitrary third-party hosts; cannot be pre-configured in images.remotePatterns
                    <img
                      src={preview.thumbnailUrl}
                      alt={preview.title ?? t("addLinkDialog.previewImage")}
                      className="h-16 w-16 flex-shrink-0 rounded object-cover"
                    />
                  ) : (
                    <div className="flex h-16 w-16 flex-shrink-0 items-center justify-center rounded bg-muted">
                      <LinkIcon className="h-6 w-6 text-muted-foreground" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1 space-y-1">
                    {preview.title && (
                      <TypographySmall className="block truncate">
                        {preview.title}
                      </TypographySmall>
                    )}
                    {preview.description && (
                      <TypographyMuted className="line-clamp-2">
                        {preview.description}
                      </TypographyMuted>
                    )}
                    <div className="flex flex-wrap gap-1">
                      {siteName && <Badge variant="secondary">{siteName}</Badge>}
                      {t.has(`type.${preview.type}`) && (
                        <Badge variant="outline">{t(`type.${preview.type}`)}</Badge>
                      )}
                    </div>
                  </div>
                </div>
                {preview.source === "HUDL" && (
                  <TypographyMuted className="mt-2 text-xs">
                    {t("authRequiredNote", { provider: "Hudl" })}
                  </TypographyMuted>
                )}
              </div>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isPending}
          >
            {tCommon("actions.cancel")}
          </Button>
          <Button
            onClick={handleAdd}
            disabled={!preview || isPending}
            focusableWhenDisabled
          >
            {isPending && preview ? (
              <>
                <Spinner data-icon="inline-start" />
                {t("addLinkDialog.adding")}
              </>
            ) : (
              t("addLinkDialog.confirm")
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
