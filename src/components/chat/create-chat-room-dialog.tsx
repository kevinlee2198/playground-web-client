"use client";

import {
  createDirectMessage,
  createGroupChat,
} from "@/app/[locale]/chat/actions";
import type { ChatRoomNode } from "@/app/api/read/chat-rooms/read-chat-rooms";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import dynamic from "next/dynamic";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { toast } from "@/components/ui/toast";
import type { ChosenPerson } from "./mutual-follow-selector";

const MutualFollowSelector = dynamic(
  () =>
    import("./mutual-follow-selector").then((m) => m.MutualFollowSelector),
  { ssr: false },
);

interface CreateChatRoomDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRoomCreated: (room: ChatRoomNode) => void;
}

export function CreateChatRoomDialog({
  open,
  onOpenChange,
  onRoomCreated,
}: CreateChatRoomDialogProps) {
  const t = useTranslations("chat");
  const tCommon = useTranslations("common");
  const [chosen, setChosen] = useState<ChosenPerson[]>([]);
  const [groupName, setGroupName] = useState("");
  const [isPending, startTransition] = useTransition();

  const handleCreate = () => {
    if (chosen.length === 0) {
      return;
    }

    if (chosen.length === 1) {
      // DM: idempotent mutation handles existing room check
      startTransition(async () => {
        try {
          const result = await createDirectMessage(chosen[0].id);

          if (result.success && result.chatRoom) {
            onRoomCreated(result.chatRoom);
            onOpenChange(false);
            resetForm();
          } else if (result.errorType === "MutualFollowRequiredError") {
            toast.add({ title: t("mutualFollowRequired"), type: "error" });
          } else {
            toast.add({ title: result.message || t("errors.createRoom"), type: "error" });
          }
        } catch (error) {
          console.error("Error in DM creation:", error);
          toast.add({ title: t("errors.createRoom"), type: "error" });
        }
      });
    } else {
      if (!groupName.trim()) {
        toast.add({ title: t("groupNameRequired"), type: "error" });
        return;
      }

      startTransition(async () => {
        try {
          const result = await createGroupChat(
            groupName.trim(),
            chosen.map(({ id }) => id),
          );

          if (result.success && result.chatRoom) {
            onRoomCreated(result.chatRoom);
            onOpenChange(false);
            resetForm();
          } else {
            toast.add({ title: result.message || t("errors.createRoom"), type: "error" });
          }
        } catch (error) {
          console.error("Error in group creation:", error);
          toast.add({ title: t("errors.createRoom"), type: "error" });
        }
      });
    }
  };

  const resetForm = () => {
    setChosen([]);
    setGroupName("");
  };

  const handleOpenChange = (newOpen: boolean) => {
    if (!newOpen && !isPending) {
      resetForm();
    }
    onOpenChange(newOpen);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("newChat")}</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <MutualFollowSelector
            chosen={chosen}
            onChosenChange={setChosen}
          />

          {chosen.length >= 2 && (
            <div>
              <label htmlFor="group-name" className="text-sm font-medium">
                {t("groupName")}
              </label>
              <Input
                id="group-name"
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                placeholder={t("groupName")}
                disabled={isPending}
              />
            </div>
          )}
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => handleOpenChange(false)}
            disabled={isPending}
          >
            {tCommon("actions.cancel")}
          </Button>
          <Button
            onClick={handleCreate}
            disabled={chosen.length === 0 || isPending}
          >
            {isPending && <Spinner data-icon="inline-start" />}
            {t("createRoom")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
