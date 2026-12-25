"use client";

import type { FollowRequestsQuery } from "@/app/api/read/follow-requests/follow-requests.generated";
import { readFollowRequests } from "@/app/api/read/follow-requests/read-follow-requests";
import {
  approveFollowRequest,
  declineFollowRequest,
} from "@/components/profile/follow-request-actions";
import { EndOfList } from "@/components/playground/end-of-list";
import { getInitials } from "@/components/ui/user-avatar";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { TypographyMuted } from "@/components/ui/typography";
import { useNextPages } from "@/hooks/use-next-pages";
import { Link } from "@/i18n/navigation";
import { Check, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useTransition } from "react";
import { toast } from "@/components/ui/toast";
import type { FollowRequestItemFragment } from "./follow-requests-list.generated";

function followRequestId(requestId: string) {
  return `follow-request-${requestId}`;
}

function FollowRequestItem({ item }: { item: FollowRequestItemFragment }) {
  const t = useTranslations("follow.requests");
  const tCommon = useTranslations("common");
  const [isPending, startTransition] = useTransition();
  const { profilePicture } = item.requester;
  const thumbnailUrl =
    profilePicture?.__typename === "ImageResource"
      ? profilePicture.thumbnailUrl
      : null;

  function handleApprove() {
    startTransition(async () => {
      const result = await approveFollowRequest(item.id);
      if (result.success) {
        toast.add({ title: t("approved") });
      } else {
        toast.add({ title: t("approveError"), type: "error" });
      }
    });
  }

  function handleDecline() {
    startTransition(async () => {
      const result = await declineFollowRequest(item.id);
      if (result.success) {
        toast.add({ title: t("declined") });
      } else {
        toast.add({ title: t("declineError"), type: "error" });
      }
    });
  }

  return (
    <li
      id={followRequestId(item.id)}
      className="flex min-h-[44px] items-center gap-3 rounded-lg border px-4 py-3"
    >
      <Link href={`/user/${item.requester.username}`} className="shrink-0">
        <Avatar>
          {thumbnailUrl ? (
            <AvatarImage src={thumbnailUrl} alt={item.requester.displayName} />
          ) : null}
          <AvatarFallback>
            {getInitials(item.requester.displayName)}
          </AvatarFallback>
        </Avatar>
      </Link>

      <div className="min-w-0 flex-1">
        <Link
          href={`/user/${item.requester.username}`}
          className="block truncate font-medium text-sm hover:underline"
        >
          {item.requester.displayName}
        </Link>
        <p className="truncate text-xs text-muted-foreground">
          @{item.requester.username}
        </p>
      </div>

      <div className="flex shrink-0 gap-2">
        <Button
          size="sm"
          onClick={handleApprove}
          disabled={isPending}
          aria-label={t("approvePerson", { name: item.requester.displayName })}
        >
          {isPending ? (
            <Spinner data-icon="inline-start" />
          ) : (
            <Check data-icon="inline-start" aria-hidden="true" />
          )}
          {t("approve")}
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={handleDecline}
          disabled={isPending}
          aria-label={tCommon("actions.declinePerson", { name: item.requester.displayName })}
        >
          <X data-icon="inline-start" aria-hidden="true" />
          {tCommon("actions.decline")}
        </Button>
      </div>
    </li>
  );
}

interface FollowRequestsListProps {
  firstPage: FollowRequestsQuery["followRequests"];
}

export function FollowRequestsList({ firstPage }: FollowRequestsListProps) {
  const t = useTranslations("follow.requests");
  const { edges, ...endOfList } = useNextPages(firstPage, (after) =>
    readFollowRequests({ after }),
  );

  if (edges.length === 0) {
    return <TypographyMuted>{t("empty")}</TypographyMuted>;
  }

  return (
    <>
      <ul className="flex flex-col gap-2" aria-live="polite">
        {edges.map(({ node }) => (
          <FollowRequestItem key={node.id} item={node} />
        ))}
      </ul>
      <EndOfList
        {...endOfList}
        headingId={followRequestId(edges[edges.length - 1].node.id)}
      />
    </>
  );
}
