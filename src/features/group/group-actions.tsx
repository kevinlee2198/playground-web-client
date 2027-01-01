"use client";

import { ChangeQuestion } from "@/components/playground/change-question";
import { NameDialog } from "@/components/playground/name-dialog";
import { PageMenu } from "@/components/playground/page-menu";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { LeaveQuestion } from "@/features/membership/leave-question";
import { useChange } from "@/hooks/use-change";
import { Link } from "@/i18n/navigation";
import { Archive, CalendarPlus, CalendarSync, LogOut, Pencil } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { closeGroup, renameGroup } from "./actions";
import type { GroupPageQuery } from "./group-page.generated";

interface GroupActionsProps {
  group: NonNullable<GroupPageQuery["group"]>;
}

export function GroupActions({ group }: GroupActionsProps) {
  const t = useTranslations();
  const change = useChange();
  const [isSaving, send] = change;
  const [asked, setAsked] = useState<"rename" | "close" | "leave" | null>(null);
  const stopAsking = () => setAsked(null);
  const menuRef = useRef<HTMLButtonElement>(null);
  const menuOrPage = () => menuRef.current ?? document.getElementById("main-content");

  const { canUpdate, canLeave } = group;
  const isAllowed = canUpdate || (asked === "leave" && canLeave);
  if (asked && !isAllowed) stopAsking();

  return (
    <>
      {canUpdate || canLeave ? (
        <PageMenu ref={menuRef}>
          {canUpdate ? (
            <>
              <DropdownMenuItem render={<Link href={`/game?group=${group.id}`} />}>
                <CalendarPlus aria-hidden="true" />
                {t("game.played.plan")}
              </DropdownMenuItem>
              <DropdownMenuItem render={<Link href={`/group/${group.id}/weekly-game`} />}>
                <CalendarSync aria-hidden="true" />
                {t("groups.weekly.one")}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => setAsked("rename")}>
                <Pencil aria-hidden="true" />
                {t("groups.rename")}
              </DropdownMenuItem>
            </>
          ) : null}
          <DropdownMenuItem variant="destructive" onClick={() => setAsked("leave")}>
            <LogOut aria-hidden="true" />
            {t("groups.leave.action")}
          </DropdownMenuItem>
          {canUpdate ? (
            <DropdownMenuItem variant="destructive" onClick={() => setAsked("close")}>
              <Archive aria-hidden="true" />
              {t("groups.close.action")}
            </DropdownMenuItem>
          ) : null}
        </PageMenu>
      ) : null}

      <NameDialog
        open={asked === "rename"}
        title={t("groups.rename")}
        change={change}
        name={group.name}
        submitLabel={t("common.actions.save")}
        save={(owner, name) => renameGroup(owner, group.id, name)}
        onClose={stopAsking}
        finalFocus={menuOrPage}
      />

      <ChangeQuestion
        open={asked === "close"}
        onOpenChange={stopAsking}
        title={t("groups.close.title")}
        description={t("groups.close.description")}
        confirmLabel={t("groups.close.action")}
        confirmVariant="destructive"
        onConfirm={() => send((owner) => closeGroup(owner, group.id), { worked: stopAsking })}
        isSending={isSaving}
        finalFocus={menuOrPage}
      />

      <LeaveQuestion
        of={{ groupId: group.id }}
        canLeave={canLeave}
        canClose={canUpdate}
        open={asked === "leave"}
        onClose={stopAsking}
        finalFocus={menuOrPage}
      />
    </>
  );
}
