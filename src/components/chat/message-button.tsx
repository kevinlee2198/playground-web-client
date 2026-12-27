"use client";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useChange } from "@/hooks/use-change";
import { useRouter } from "@/i18n/navigation";
import { MessageCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { createDirectMessage } from "./actions";

interface MessageButtonProps {
  userId: string;
}

export function MessageButton({ userId }: MessageButtonProps) {
  const t = useTranslations("profile");
  const router = useRouter();
  const [isPending, send] = useChange();

  const handleClick = () => {
    send((owner) => createDirectMessage(owner, userId), {
      worked: ({ chatRoom }) => router.push(`/chat?room=${chatRoom.id}`),
    });
  };

  return (
    <Button variant="outline" onClick={handleClick} disabled={isPending} focusableWhenDisabled>
      {isPending ? (
        <Spinner data-icon="inline-start" />
      ) : (
        <MessageCircle data-icon="inline-start" />
      )}
      {t("message")}
    </Button>
  );
}
