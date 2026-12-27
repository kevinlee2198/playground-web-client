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
import { useRef, useState, useTransition } from "react";
import { toast } from "@/components/ui/toast";
import { CHAT_ROOM_NAME_MAX_LENGTH } from "@/lib/constants";
import { sentenceOfError } from "@/lib/graphql-result";
import type { ChosenPerson, MutualFollowSelectorHandle } from "./mutual-follow-selector";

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
  const selectorRef = useRef<MutualFollowSelectorHandle>(null);

  const handleCreate = () => {
    const isGroup = chosen.length > 1;
    const name = groupName.trim();
    if (isGroup && !name) {
      toast.add({ title: t("groupNameRequired"), type: "error" });
      return;
    }

    startTransition(async () => {
      try {
        const result = isGroup
          ? await createGroupChat(
              name,
              chosen.map(({ id }) => id),
            )
          : await createDirectMessage(chosen[0].id);

        if (result.success && result.chatRoom) {
          onRoomCreated(result.chatRoom);
          onOpenChange(false);
          resetForm();
          return;
        }

        const sentence = sentenceOfError(result.errorType);
        toast.add({ title: tCommon(`outcomes.${sentence}`), type: "error" });
        if (sentence === "refused") selectorRef.current?.readAgain();
      } catch (error) {
        console.error("Error in chat creation:", error);
        toast.add({ title: tCommon("outcomes.failed"), type: "error" });
      }
    });
  };

  const resetForm = () => {
    setChosen([]);
    setGroupName("");
  };

  const handleOpenChange = (newOpen: boolean) => {
    if (isPending) return;
    if (!newOpen) resetForm();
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
            handleRef={selectorRef}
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
                maxLength={CHAT_ROOM_NAME_MAX_LENGTH}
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
