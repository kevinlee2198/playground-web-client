"use client";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { TypographyP } from "@/components/ui/typography";
import { useChange } from "@/hooks/use-change";
import { useRouter } from "@/i18n/navigation";
import { MessageCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { createDirectMessage } from "./actions";

interface MessageButtonProps {
  userId: string;
  whyNot?: string;
}

export function MessageButton({ userId, whyNot }: MessageButtonProps) {
  const t = useTranslations("profile");
  const router = useRouter();
  const [isPending, send] = useChange();

  const handleClick = () => {
    if (whyNot) return;
    send((owner) => createDirectMessage(owner, userId), {
      worked: ({ chatRoom }) => router.push(`/chat?room=${chatRoom.id}`),
    });
  };

  return (
    <TooltipProvider>
      <Tooltip disabled={!whyNot}>
        <TooltipTrigger
          render={
            <Button
              variant="outline"
              onClick={handleClick}
              disabled={isPending}
              focusableWhenDisabled
              aria-disabled={isPending || !!whyNot}
            >
              {isPending ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <MessageCircle data-icon="inline-start" />
              )}
              {t("message")}
            </Button>
          }
        />
        <TooltipContent>
          <TypographyP>{whyNot}</TypographyP>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
