"use client";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { TypographyMuted } from "@/components/ui/typography";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import { readReportedFile } from "../reads/read-reported-file";

interface ReportedFileProps {
  caseId: string;
  copyNumber: number;
  isVideo: boolean;
  copyDateId: string;
}

export function ReportedFile({ caseId, copyNumber, isVideo, copyDateId }: ReportedFileProps) {
  const t = useTranslations();
  const buttonId = useId();
  const [url, setUrl] = useState<string | null>(null);
  const [isReading, setIsReading] = useState(false);
  const [failure, setFailure] = useState<"signIn" | "failed" | null>(null);

  async function show() {
    setIsReading(true);
    setFailure(null);
    const result = await readReportedFile({ caseId, copyNumber });
    setIsReading(false);
    if (result.kind === "loaded") setUrl(result.data);
    else setFailure(result.kind === "signIn" ? "signIn" : "failed");
  }

  function handleBrokenFile() {
    setUrl(null);
    setFailure("failed");
  }

  const kind = isVideo ? "video" : "picture";
  const media = {
    src: url ?? undefined,
    onError: handleBrokenFile,
    className: "h-64 w-full max-w-sm rounded-lg border bg-muted object-contain",
  };

  return (
    <div className="flex flex-col items-start gap-3">
      <Button
        id={buttonId}
        aria-labelledby={`${buttonId} ${copyDateId}`}
        variant="outline"
        onClick={url ? () => setUrl(null) : show}
        disabled={isReading}
        focusableWhenDisabled
        aria-busy={isReading}
      >
        {isReading ? <Spinner data-icon="inline-start" /> : null}
        {t(`report.staff.file.${kind}.${url ? "hide" : "show"}`)}
      </Button>
      <div role="alert">
        {failure ? <TypographyMuted>{t(`common.outcomes.${failure}`)}</TypographyMuted> : null}
      </div>
      {url && isVideo ? (
        <video {...media} controls muted playsInline aria-label={t("report.staff.file.video.label")}>
          {t("common.errors.videoNotSupported")}
        </video>
      ) : null}
      {url && !isVideo ? (
        // eslint-disable-next-line @next/next/no-img-element -- a signed address that works for a short time only; next/image would keep a copy on the app's server
        <img {...media} alt={t("report.staff.file.picture.label")} />
      ) : null}
    </div>
  );
}
