"use client";

import { useMoveOn } from "@/components/playground/arrival";
import { ChangeQuestion } from "@/components/playground/change-question";
import { pagePanelId } from "@/components/playground/page-tabs";
import { useChange } from "@/hooks/use-change";
import { useLatestParams } from "@/hooks/use-latest-params";
import { useTranslations } from "next-intl";
import { useRef } from "react";
import { leaveCommunity } from "./actions";

interface LeaveQuestionProps {
  of: { groupId: string } | { leagueId: string };
  canLeave: boolean;
  canClose: boolean;
  open: boolean;
  onClose: () => void;
  finalFocus: () => HTMLElement | null;
}

export function LeaveQuestion({
  of,
  canLeave,
  canClose,
  open,
  onClose,
  finalFocus,
}: LeaveQuestionProps) {
  const t = useTranslations();
  const { changeParams } = useLatestParams();
  const showsPeople = useRef(false);
  const moveOn = useMoveOn();
  const [isSaving, send] = useChange();
  const dialog = { open, onOpenChange: onClose, isSending: isSaving, finalFocus };

  if (!canLeave) {
    return (
      <ChangeQuestion
        {...dialog}
        title={t(`membership.onlyOrganizer.${canClose ? "titleOrClose" : "title"}`)}
        description={t("membership.onlyOrganizer.description")}
        confirmLabel={t("membership.onlyOrganizer.action")}
        onConfirm={() => {
          showsPeople.current = true;
          changeParams({ tab: "people" }, "withoutReading");
          onClose();
        }}
        finalFocus={() => {
          const people = showsPeople.current && document.getElementById(pagePanelId("people"));
          showsPeople.current = false;
          return people || finalFocus();
        }}
      />
    );
  }

  const kind = "groupId" in of ? "groups" : "leagues";
  return (
    <ChangeQuestion
      {...dialog}
      title={t(`${kind}.leave.title`)}
      description={t(`${kind}.leave.description`)}
      confirmLabel={t(`${kind}.leave.action`)}
      confirmVariant="destructive"
      onConfirm={() =>
        send((owner) => leaveCommunity(owner, of), { worked: () => moveOn("/games?tab=groups") })
      }
    />
  );
}
