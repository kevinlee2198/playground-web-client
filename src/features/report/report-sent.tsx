"use client";

import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";
import { TypographyP } from "@/components/ui/typography";
import { blockUser } from "@/features/people/actions";
import type { useChange } from "@/hooks/use-change";
import { focusHeading } from "@/lib/focus-heading";
import { useTranslations } from "next-intl";
import { useEffect, useId } from "react";

export interface PersonToBlock {
  id: string;
  displayName: string;
  onBlocked: () => void;
}

interface ReportSentProps {
  change: ReturnType<typeof useChange>;
  personToBlock?: PersonToBlock;
  onRefused: () => void;
  onClose: () => void;
}

export function ReportSent({
  change: [isBlocking, send],
  personToBlock,
  onRefused,
  onClose,
}: ReportSentProps) {
  const t = useTranslations();
  const thanksId = useId();

  useEffect(() => focusHeading(thanksId), [thanksId]);

  return (
    <>
      <TypographyP id={thanksId} className="outline-none">
        {t("report.thanks")}
      </TypographyP>
      <DialogFooter>
        {personToBlock ? (
          <Button
            variant="outline"
            className="max-w-full shrink"
            onClick={() =>
              send((owner) => blockUser(owner, personToBlock.id), {
                worked: personToBlock.onBlocked,
                readAgain: onRefused,
              })
            }
            disabled={isBlocking}
            focusableWhenDisabled
          >
            {isBlocking ? <Spinner data-icon="inline-start" /> : null}
            <span className="truncate">
              {t("block.blockPerson", { name: personToBlock.displayName })}
            </span>
          </Button>
        ) : null}
        <Button onClick={onClose} disabled={isBlocking}>
          {t("common.actions.close")}
        </Button>
      </DialogFooter>
    </>
  );
}
