"use client";

import { unblockUser } from "@/app/[locale]/user/[username]/actions";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { TypographyMuted, TypographyP } from "@/components/ui/typography";
import { ShieldOff } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { toast } from "@/components/ui/toast";

export interface BlockedUserEntry {
  userId: string;
  displayName: string;
  username: string;
}

function BlockedUserItem({ entry }: { entry: BlockedUserEntry }) {
  const t = useTranslations("settings.blocked");
  const tBlock = useTranslations("profile.block");
  const [isPending, startTransition] = useTransition();
  const [isUnblocked, setIsUnblocked] = useState(false);

  const handleUnblock = () => {
    startTransition(async () => {
      const result = await unblockUser(entry.userId);
      if (result.success) {
        setIsUnblocked(true);
        toast.add({ title: tBlock("unblockSuccess"), type: "success" });
      } else {
        toast.add({ title: t("unblockError"), type: "error" });
      }
    });
  };

  if (isUnblocked) {
    return null;
  }

  return (
    <div className="flex items-center justify-between rounded-lg border px-4 py-3">
      <TypographyP className="font-medium">{entry.displayName}</TypographyP>
      <Button
        variant="outline"
        size="sm"
        onClick={handleUnblock}
        disabled={isPending}
      >
        {isPending ? (
          <Spinner data-icon="inline-start" />
        ) : (
          <ShieldOff data-icon="inline-start" />
        )}
        {tBlock("unblockUser")}
      </Button>
    </div>
  );
}

interface BlockedUsersListProps {
  entries: BlockedUserEntry[];
}

export function BlockedUsersList({ entries }: BlockedUsersListProps) {
  const t = useTranslations("settings.blocked");

  if (entries.length === 0) {
    return (
      <TypographyMuted>{t("empty")}</TypographyMuted>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      {entries.map((entry) => (
        <BlockedUserItem key={entry.userId} entry={entry} />
      ))}
    </div>
  );
}
