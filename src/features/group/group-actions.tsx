"use client";

import { ChangeQuestion } from "@/components/playground/change-question";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useChange } from "@/hooks/use-change";
import { Link, useRouter } from "@/i18n/navigation";
import { Archive, CalendarPlus, LogOut, MoreHorizontal, Pencil } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { closeGroup, leaveGroup } from "./actions";
import type { GroupPageQuery } from "./group-page.generated";
import { RenameGroupForm } from "./rename-group-form";

interface GroupActionsProps {
  group: NonNullable<GroupPageQuery["group"]>;
}

export function GroupActions({ group }: GroupActionsProps) {
  const t = useTranslations();
  const router = useRouter();
  const change = useChange();
  const [isSaving, send] = change;
  const [asked, setAsked] = useState<"rename" | "close" | "leave" | null>(null);
  const stopAsking = () => setAsked(null);
  const menuRef = useRef<HTMLButtonElement>(null);
  const menuOrPage = () => menuRef.current ?? document.getElementById("main-content");

  const { canUpdate, canLeave } = group;
  const isAllowed = asked === "leave" ? canLeave : canUpdate;
  if (asked && !isAllowed) stopAsking();

  return (
    <>
      {canUpdate || canLeave ? (
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                ref={menuRef}
                variant="outline"
                size="icon"
                aria-label={t("common.actions.moreOptions")}
                className="min-h-11 min-w-11"
              />
            }
          >
            <MoreHorizontal aria-hidden="true" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {canUpdate ? (
              <>
                <DropdownMenuItem render={<Link href={`/game?group=${group.id}`} />}>
                  <CalendarPlus aria-hidden="true" />
                  {t("game.played.plan")}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setAsked("rename")}>
                  <Pencil aria-hidden="true" />
                  {t("groups.rename")}
                </DropdownMenuItem>
              </>
            ) : null}
            {canLeave ? (
              <DropdownMenuItem variant="destructive" onClick={() => setAsked("leave")}>
                <LogOut aria-hidden="true" />
                {t("groups.leave.action")}
              </DropdownMenuItem>
            ) : null}
            {canUpdate ? (
              <DropdownMenuItem variant="destructive" onClick={() => setAsked("close")}>
                <Archive aria-hidden="true" />
                {t("groups.close.action")}
              </DropdownMenuItem>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}

      <Dialog
        open={asked === "rename"}
        onOpenChange={isSaving ? undefined : stopAsking}
        disablePointerDismissal
      >
        <DialogContent finalFocus={menuOrPage}>
          <DialogHeader>
            <DialogTitle>{t("groups.rename")}</DialogTitle>
          </DialogHeader>
          <RenameGroupForm change={change} group={group} onClose={stopAsking} />
        </DialogContent>
      </Dialog>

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

      <ChangeQuestion
        open={asked === "leave"}
        onOpenChange={stopAsking}
        title={t("groups.leave.title")}
        description={t("groups.leave.description")}
        confirmLabel={t("groups.leave.action")}
        confirmVariant="destructive"
        onConfirm={() =>
          send((owner) => leaveGroup(owner, group.id), {
            worked: () => router.push("/games?tab=groups"),
          })
        }
        isSending={isSaving}
        finalFocus={menuOrPage}
      />
    </>
  );
}
