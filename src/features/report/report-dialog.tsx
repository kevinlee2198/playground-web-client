"use client";

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useChange } from "@/hooks/use-change";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { ReportForm, type ReportFormProps } from "./report-form";
import { type PersonToBlock, ReportSent } from "./report-sent";

interface ReportDialogProps extends Pick<ReportFormProps, "reported" | "isChatOfTwo"> {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  personToBlock?: PersonToBlock;
  onReadAgain?: () => void;
}

export function ReportDialog({
  open,
  onOpenChange,
  reported,
  ...steps
}: ReportDialogProps) {
  const t = useTranslations("report");
  const reportChange = useChange();
  const blockChange = useChange();
  const isSaving = reportChange[0] || blockChange[0];

  return (
    <Dialog
      open={open}
      onOpenChange={isSaving ? undefined : onOpenChange}
      disablePointerDismissal
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="pr-8">{t(`title.${reported.thing}`)}</DialogTitle>
        </DialogHeader>
        <ReportSteps
          {...steps}
          reported={reported}
          reportChange={reportChange}
          blockChange={blockChange}
          onClose={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}

interface ReportStepsProps
  extends Pick<ReportDialogProps, "reported" | "isChatOfTwo" | "personToBlock" | "onReadAgain"> {
  reportChange: ReturnType<typeof useChange>;
  blockChange: ReturnType<typeof useChange>;
  onClose: () => void;
}

function ReportSteps({
  reported,
  isChatOfTwo,
  personToBlock,
  onReadAgain,
  reportChange,
  blockChange,
  onClose,
}: ReportStepsProps) {
  const [isSent, setIsSent] = useState(false);

  if (isSent) {
    return <ReportSent change={blockChange} personToBlock={personToBlock} onClose={onClose} />;
  }
  return (
    <ReportForm
      change={reportChange}
      reported={reported}
      isChatOfTwo={isChatOfTwo}
      onSent={() => setIsSent(true)}
      onRefused={() => {
        onClose();
        onReadAgain?.();
      }}
      onCancel={onClose}
    />
  );
}
