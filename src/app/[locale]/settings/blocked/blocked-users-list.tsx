"use client";

import type { BlockedUsersQuery } from "@/app/api/read/blocked-users/blocked-users.generated";
import { readBlockedUsers } from "@/app/api/read/blocked-users/read-blocked-users";
import { EndOfList } from "@/components/playground/end-of-list";
import { unblockUser } from "@/components/profile/actions";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { TypographyMuted, TypographyP } from "@/components/ui/typography";
import { useChange } from "@/hooks/use-change";
import { useFocusAfterRow } from "@/hooks/use-focus-after-row";
import { useNextPages } from "@/hooks/use-next-pages";
import { ShieldOff } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

const HEADING_ID = "blocked-users-heading";

type BlockedUsers = BlockedUsersQuery["blockedUsers"];
type BlockedUser = BlockedUsers["edges"][number]["node"];

interface BlockedUserItemProps {
  user: BlockedUser;
  onUnblocked: () => void;
}

function BlockedUserItem({ user, onUnblocked }: BlockedUserItemProps) {
  const t = useTranslations("block");
  const [isPending, send] = useChange();
  const rowRef = useFocusAfterRow(HEADING_ID);

  const handleUnblock = () => {
    send((owner) => unblockUser(owner, user.id), { worked: onUnblocked });
  };

  return (
    <li
      ref={rowRef}
      className="flex items-center justify-between rounded-lg border px-4 py-3"
    >
      <TypographyP className="font-medium">{user.displayName}</TypographyP>
      <Button
        variant="outline"
        size="sm"
        onClick={handleUnblock}
        disabled={isPending}
        focusableWhenDisabled
        aria-label={t("unblockPerson", { name: user.displayName })}
      >
        {isPending ? (
          <Spinner data-icon="inline-start" />
        ) : (
          <ShieldOff data-icon="inline-start" />
        )}
        {t("unblockUser")}
      </Button>
    </li>
  );
}

interface BlockedUsersListProps {
  firstPage: BlockedUsers;
}

export function BlockedUsersList({ firstPage }: BlockedUsersListProps) {
  const t = useTranslations("block.list");
  const { edges, ...endOfList } = useNextPages(firstPage, (after) => readBlockedUsers({ after }));
  const [unblockedIds, setUnblockedIds] = useState<string[]>([]);
  const blocked = edges.filter(({ node }) => !unblockedIds.includes(node.id));

  if (blocked.length === 0 && !endOfList.hasNextPage) {
    return <TypographyMuted>{t("empty")}</TypographyMuted>;
  }

  return (
    <>
      <ul className="flex flex-col gap-2">
        {blocked.map(({ node }) => (
          <BlockedUserItem
            key={node.id}
            user={node}
            onUnblocked={() => setUnblockedIds((ids) => [...ids, node.id])}
          />
        ))}
      </ul>
      <EndOfList {...endOfList} headingId={HEADING_ID} />
    </>
  );
}
