"use client";

import { expectArrival } from "@/components/playground/arrival";
import { Button } from "@/components/ui/button";
import { buttonVariants } from "@/components/ui/button-variants";
import { TypographySmall } from "@/components/ui/typography";
import { acceptInvitation, declineInvitation } from "@/features/membership/actions";
import { communityPath } from "@/features/membership/community-path";
import { useChange } from "@/hooks/use-change";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import type { NotificationEntry_InvitationReceivedNotification_Fragment as InvitationNotification } from "./notification-item.generated";

interface InvitationAnswerProps {
  notification: InvitationNotification;
  readAgain: () => void;
}

function focusAreaAfter(buttons: HTMLDivElement) {
  const area = buttons.parentElement;
  return () => {
    if (!buttons.contains(document.activeElement)) return;
    queueMicrotask(() => (area?.querySelector("a") ?? area)?.focus());
  };
}

export function InvitationAnswer({ notification, readAgain }: InvitationAnswerProps) {
  const { community, invitation } = notification;
  const t = useTranslations();
  const pathname = usePathname();
  const [isSaving, send] = useChange();
  const [answer, setAnswer] = useState<"joined" | "declined" | null>(null);
  const linkRef = useRef<HTMLAnchorElement>(null);

  const path = community && communityPath(community);
  const isOpen = community && invitation && !answer;
  const outcomes = {
    joined: t("notifications.templates.invitation.joined"),
    declined: t("follow.requests.declined"),
  };

  return (
    <div tabIndex={-1} className="mt-2 flex flex-wrap items-center gap-2 outline-none">
      {isOpen ? (
        <div ref={focusAreaAfter} className="flex gap-2">
          <Button
            size="sm"
            disabled={isSaving}
            focusableWhenDisabled
            aria-label={t("notifications.templates.invitation.join", { name: community.name })}
            onClick={() =>
              send((owner) => acceptInvitation(owner, invitation.id), {
                worked: () => setAnswer("joined"),
                readAgain,
              })
            }
          >
            {t("membership.join.action")}
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={isSaving}
            focusableWhenDisabled
            aria-label={t("common.actions.declinePerson", { name: community.name })}
            onClick={() =>
              send((owner) => declineInvitation(owner, invitation.id), {
                worked: () => setAnswer("declined"),
                readAgain,
              })
            }
          >
            {t("common.actions.decline")}
          </Button>
        </div>
      ) : (
        <TypographySmall className="text-muted-foreground">
          {answer ? outcomes[answer] : t("follow.requests.noLongerPending")}
        </TypographySmall>
      )}
      {path && !isOpen && answer !== "declined" ? (
        <Link
          ref={linkRef}
          href={path}
          className={cn(buttonVariants({ variant: "link", size: "sm" }), "max-w-full")}
          onNavigate={(event) => {
            if (pathname === path) {
              // Next keeps a "not found" page on the screen until the address changes.
              event.preventDefault();
              window.location.reload();
              return;
            }
            expectArrival();
            linkRef.current?.blur();
          }}
        >
          <span className="truncate">
            {t("notifications.templates.invitation.goTo", { name: community.name })}
          </span>
        </Link>
      ) : null}
    </div>
  );
}
