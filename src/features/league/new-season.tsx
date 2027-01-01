"use client";

import { NameDialog } from "@/components/playground/name-dialog";
import { Button } from "@/components/ui/button";
import { useChange } from "@/hooks/use-change";
import { useLatestParams } from "@/hooks/use-latest-params";
import { focusPageTitleIfLost } from "@/lib/focus-heading";
import { useTranslations } from "next-intl";
import { useLayoutEffect, useRef, useState } from "react";
import { createSeason } from "./actions";

interface NewSeasonDialogProps {
  leagueId: string;
  open: boolean;
  onClose: () => void;
  finalFocus?: () => HTMLElement | null;
}

export function NewSeasonDialog({ leagueId, open, onClose, finalFocus }: NewSeasonDialogProps) {
  const t = useTranslations();
  const change = useChange();
  const { changeParams } = useLatestParams();
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());

  return (
    <NameDialog
      open={open}
      title={t("leagues.newSeason")}
      change={change}
      name=""
      submitLabel={t("leagues.newSeason")}
      save={async (owner, name) => {
        const outcome = await createSeason(owner, { leagueId, name, requestId });
        if (outcome.kind === "worked") {
          setRequestId(crypto.randomUUID());
          changeParams({ season: outcome.data.season.id, tab: "teams", when: null });
        }
        return outcome;
      }}
      onClose={onClose}
      finalFocus={finalFocus}
    />
  );
}

export function FirstSeason({ leagueId }: { leagueId: string }) {
  const t = useTranslations("leagues");
  const [isOpen, setIsOpen] = useState(false);
  const partRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const part = partRef.current;
    return () => {
      queueMicrotask(() => {
        if (!part?.isConnected) focusPageTitleIfLost();
      });
    };
  }, []);

  return (
    <div ref={partRef} className="flex justify-center">
      <Button className="min-h-11" onClick={() => setIsOpen(true)}>
        {t("newSeason")}
      </Button>
      <NewSeasonDialog leagueId={leagueId} open={isOpen} onClose={() => setIsOpen(false)} />
    </div>
  );
}
