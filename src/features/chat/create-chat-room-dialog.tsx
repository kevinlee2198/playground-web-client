"use client";

import type { ChatRoomNode } from "@/app/api/read/chat-rooms/read-chat-rooms";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import type { CreateGroupChatInput } from "@/graphql/inputs.generated";
import { useChange } from "@/hooks/use-change";
import { CHAT_ROOM_NAME_MAX_LENGTH } from "@/lib/constants";
import { useTranslations } from "next-intl";
import dynamic from "next/dynamic";
import { useRef, useState } from "react";
import { createDirectMessage, createGroupChat } from "./actions";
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

type Group = Pick<CreateGroupChatInput, "name" | "userIds">;

function isSameGroup(a: Group, b: Group) {
  return (
    a.name === b.name &&
    a.userIds.length === b.userIds.length &&
    a.userIds.every((id) => b.userIds.includes(id))
  );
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
  const [isNameMissing, setIsNameMissing] = useState(false);
  const [isPending, send] = useChange();
  const selectorRef = useRef<MutualFollowSelectorHandle>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const lastSentRef = useRef<CreateGroupChatInput>(null);

  const close = () => {
    lastSentRef.current = null;
    setChosen([]);
    setGroupName("");
    setIsNameMissing(false);
    onOpenChange(false);
  };

  const handleCreate = () => {
    const handlers = {
      worked: ({ chatRoom }: { chatRoom: ChatRoomNode }) => {
        onRoomCreated(chatRoom);
        close();
      },
      readAgain: () => selectorRef.current?.readAgain(),
    };

    const userIds = chosen.map(({ id }) => id);
    if (userIds.length === 1) {
      send((owner) => createDirectMessage(owner, userIds[0]), handlers);
      return;
    }

    const name = groupName.trim();
    if (!name) {
      setIsNameMissing(true);
      nameInputRef.current?.focus();
      return;
    }
    const lastSent = lastSentRef.current;
    const requestId =
      lastSent && isSameGroup(lastSent, { name, userIds })
        ? lastSent.requestId
        : crypto.randomUUID();
    const input = { requestId, name, userIds };
    lastSentRef.current = input;
    send((owner) => createGroupChat(owner, input), handlers);
  };

  const handleOpenChange = (newOpen: boolean) => {
    if (!newOpen && !isPending) close();
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange} disablePointerDismissal>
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
            <Field data-invalid={isNameMissing || undefined}>
              <FieldLabel htmlFor="group-name">{t("groupName")}</FieldLabel>
              <Input
                ref={nameInputRef}
                id="group-name"
                value={groupName}
                onChange={(e) => {
                  setIsNameMissing(false);
                  setGroupName(e.target.value);
                }}
                placeholder={t("groupName")}
                maxLength={CHAT_ROOM_NAME_MAX_LENGTH}
                readOnly={isPending}
                aria-invalid={isNameMissing || undefined}
                aria-describedby={isNameMissing ? "group-name-error" : undefined}
              />
              {isNameMissing ? (
                <FieldError id="group-name-error">{tCommon("errors.required")}</FieldError>
              ) : null}
            </Field>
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
            focusableWhenDisabled
          >
            {isPending && <Spinner data-icon="inline-start" />}
            {t("createRoom")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
