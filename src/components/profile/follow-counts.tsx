"use client";

import { TypographySmall } from "@/components/ui/typography";
import { cn } from "@/lib/utils";
import { useTranslations } from "next-intl";
import dynamic from "next/dynamic";
import { useState } from "react";

const FollowListDialog = dynamic(
  () =>
    import("./follow-list-dialog").then((m) => m.FollowListDialog),
  { ssr: false },
);

interface FollowCountsProps {
  userId: string;
  followerCount: number;
  followingCount: number;
  isOwnProfile: boolean;
  listsVisible: boolean;
}

export function FollowCounts({
  userId,
  followerCount,
  followingCount,
  isOwnProfile,
  listsVisible,
}: FollowCountsProps) {
  const t = useTranslations("profile.follow");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogType, setDialogType] = useState<"followers" | "following">(
    "followers",
  );

  function openDialog(type: "followers" | "following") {
    setDialogType(type);
    setDialogOpen(true);
  }

  return (
    <>
      <div className="flex items-center gap-6">
        <FollowCount
          count={followerCount}
          label={t("followers")}
          onClick={listsVisible ? () => openDialog("followers") : null}
        />
        <FollowCount
          count={followingCount}
          label={t("followingLabel")}
          onClick={listsVisible ? () => openDialog("following") : null}
        />
      </div>

      {listsVisible ? (
        <FollowListDialog
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          userId={userId}
          type={dialogType}
          isOwnProfile={isOwnProfile}
        />
      ) : null}
    </>
  );
}

interface FollowCountProps {
  count: number;
  label: string;
  onClick: (() => void) | null;
}

function FollowCount({ count, label, onClick }: FollowCountProps) {
  const className = "flex min-h-11 items-center gap-1.5 py-3";
  const content = (
    <>
      <span className="tabular-nums font-semibold">{count}</span>{" "}
      <TypographySmall className="text-muted-foreground">{label}</TypographySmall>
    </>
  );

  if (onClick === null) {
    return <div className={className}>{content}</div>;
  }

  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(className, "transition-opacity hover:opacity-70")}
    >
      {content}
    </button>
  );
}
