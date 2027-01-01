"use client";

import { useMoveOn } from "@/components/playground/arrival";
import { ChangeQuestion } from "@/components/playground/change-question";
import { useChange } from "@/hooks/use-change";
import { useRouter } from "@/i18n/navigation";
import { useTranslations } from "next-intl";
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
  const router = useRouter();
  const moveOn = useMoveOn();
  const [isSaving, send] = useChange();
  const dialog = { open, onOpenChange: onClose, isSending: isSaving, finalFocus };

  if (!canLeave) {
    const page = "groupId" in of ? `/group/${of.groupId}` : `/league/${of.leagueId}`;
    return (
      <ChangeQuestion
        {...dialog}
        title={t(`membership.onlyOrganizer.${canClose ? "titleOrClose" : "title"}`)}
        description={t("membership.onlyOrganizer.description")}
        confirmLabel={t("membership.onlyOrganizer.action")}
        onConfirm={() => {
          onClose();
          router.push(`${page}?tab=people`);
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
