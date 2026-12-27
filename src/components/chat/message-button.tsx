"use client";

import { createDirectMessage } from "@/app/[locale]/chat/actions";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useRouter } from "@/i18n/navigation";
import { sentenceOfError } from "@/lib/graphql-result";
import { MessageCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "@/components/ui/toast";

interface MessageButtonProps {
  userId: string;
}

export function MessageButton({ userId }: MessageButtonProps) {
  const t = useTranslations("profile");
  const tOutcomes = useTranslations("common.outcomes");
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);

  const handleClick = async () => {
    setIsLoading(true);

    try {
      // Idempotent: returns existing DM if one already exists
      const result = await createDirectMessage(userId);

      if (result.success && result.chatRoom) {
        router.push(`/chat?room=${result.chatRoom.id}`);
      } else {
        const sentence = sentenceOfError(result.errorType);
        toast.add({ title: tOutcomes(sentence), type: "error" });
        if (sentence === "refused") router.refresh();
      }
    } catch (error) {
      console.error("Error creating/finding DM:", error);
      toast.add({ title: tOutcomes("failed"), type: "error" });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Button variant="outline" onClick={handleClick} disabled={isLoading}>
      {isLoading ? (
        <Spinner data-icon="inline-start" />
      ) : (
        <MessageCircle data-icon="inline-start" />
      )}
      {t("message")}
    </Button>
  );
}
