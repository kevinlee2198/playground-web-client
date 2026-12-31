"use client";

import { ChangeQuestion } from "@/components/playground/change-question";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useChange } from "@/hooks/use-change";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { dismissReports } from "./actions";

interface DismissReportsProps {
  caseId: string;
  lastReportNumber: number | null;
  headingId: string;
}

export function DismissReports({ caseId, lastReportNumber, headingId }: DismissReportsProps) {
  const t = useTranslations("report.staff.dismiss");
  const [isSending, send] = useChange();
  const [isAsking, setIsAsking] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);

  function dismiss() {
    if (lastReportNumber === null) return;
    send((owner) => dismissReports(owner, caseId, lastReportNumber), {
      worked: () => setIsAsking(false),
      readAgain: () => setIsAsking(false),
    });
  }

  return (
    <>
      {lastReportNumber === null ? null : (
        <Button ref={buttonRef} className="self-start" onClick={() => setIsAsking(true)}>
          {t("action")}
        </Button>
      )}
      <ChangeQuestion
        open={isAsking}
        onOpenChange={setIsAsking}
        title={t("question")}
        description={t("description")}
        confirmLabel={
          <>
            {isSending ? <Spinner data-icon="inline-start" /> : null}
            {t("action")}
          </>
        }
        onConfirm={dismiss}
        isSending={isSending}
        finalFocus={() => buttonRef.current ?? document.getElementById(headingId)}
      />
    </>
  );
}
