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
import { type Reported, ReportForm } from "./report-form";
import { type PersonToBlock, ReportSent } from "./report-sent";

interface ReportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  reported: Reported;
  isChatOfTwo?: boolean;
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
  const change = useChange();
  const [isSaving] = change;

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
          change={change}
          onClose={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}

interface ReportStepsProps extends Omit<ReportDialogProps, "open" | "onOpenChange"> {
  change: ReturnType<typeof useChange>;
  onClose: () => void;
}

function ReportSteps({
  reported,
  isChatOfTwo,
  personToBlock,
  onReadAgain,
  change,
  onClose,
}: ReportStepsProps) {
  const [isSent, setIsSent] = useState(false);

  function closeAndReadAgain() {
    onClose();
    onReadAgain?.();
  }

  if (isSent) {
    return (
      <ReportSent
        change={change}
        personToBlock={personToBlock}
        onRefused={closeAndReadAgain}
        onClose={onClose}
      />
    );
  }
  return (
    <ReportForm
      change={change}
      reported={reported}
      isChatOfTwo={isChatOfTwo}
      onSent={() => setIsSent(true)}
      onRefused={closeAndReadAgain}
      onCancel={onClose}
    />
  );
}
