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
  const renaming = useChange();
  const [isRenaming] = renaming;
  const [isClosing, sendClose] = useChange();
  const [isLeaving, sendLeave] = useChange();
  const [asked, setAsked] = useState<"rename" | "close" | "leave" | null>(null);
  const menuRef = useRef<HTMLButtonElement>(null);
  const menuOrPage = () => menuRef.current ?? document.getElementById("main-content");

  const { canUpdate, canLeave } = group;
  if ((asked === "leave" && !canLeave) || (asked && asked !== "leave" && !canUpdate)) {
    setAsked(null);
  }

  function askOnly(question: typeof asked) {
    return (isOpen: boolean) => setAsked(isOpen ? question : null);
  }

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
        onOpenChange={isRenaming ? undefined : askOnly("rename")}
        disablePointerDismissal
      >
        <DialogContent finalFocus={menuOrPage}>
          <DialogHeader>
            <DialogTitle>{t("groups.rename")}</DialogTitle>
          </DialogHeader>
          <RenameGroupForm change={renaming} group={group} onClose={() => setAsked(null)} />
        </DialogContent>
      </Dialog>

      <ChangeQuestion
        open={asked === "close"}
        onOpenChange={askOnly("close")}
        title={t("groups.close.title")}
        description={t("groups.close.description")}
        confirmLabel={t("groups.close.action")}
        confirmVariant="destructive"
        onConfirm={() =>
          sendClose((owner) => closeGroup(owner, group.id), { worked: () => setAsked(null) })
        }
        isSending={isClosing}
        finalFocus={menuOrPage}
      />

      <ChangeQuestion
        open={asked === "leave"}
        onOpenChange={askOnly("leave")}
        title={t("groups.leave.title")}
        description={t("groups.leave.description")}
        confirmLabel={t("groups.leave.action")}
        confirmVariant="destructive"
        onConfirm={() =>
          sendLeave((owner) => leaveGroup(owner, group.id), {
            worked: () => router.push("/games?tab=groups"),
          })
        }
        isSending={isLeaving}
        finalFocus={menuOrPage}
      />
    </>
  );
}
