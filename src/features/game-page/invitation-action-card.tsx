"use client";

import {
  acceptGameInvitation,
  declineGameInvitation,
} from "@/features/game-page/invitation-actions";
import { Button } from "@/components/ui/button";
import { TypographyMuted, TypographySmall } from "@/components/ui/typography";
import { GameInvitationStatus } from "@/graphql/enums.generated";
import { useChange } from "@/hooks/use-change";
import { CheckCircle, Mail } from "lucide-react";
import { useTranslations } from "next-intl";
import type { InvitationActionCardFragment } from "./invitation-action-card.generated";

interface InvitationActionCardProps {
  invitation: InvitationActionCardFragment;
  isParticipant: boolean;
  canJoinTeam: boolean;
  canJoinGame: boolean;
}

export function InvitationActionCard({
  invitation,
  isParticipant,
  canJoinTeam,
  canJoinGame,
}: InvitationActionCardProps) {
  const t = useTranslations("invitations");
  const tCommon = useTranslations("common");
  const [isPending, send] = useChange();

  if (isParticipant) return null;

  function handleAccept() {
    send((owner) => acceptGameInvitation(owner, invitation.id));
  }

  function handleDecline() {
    send((owner) => declineGameInvitation(owner, invitation.id));
  }

  if (invitation.status === GameInvitationStatus.PENDING) {
    return (
      <div className="mt-4 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-4">
        <div className="flex items-start gap-3">
          <Mail className="mt-0.5 size-5 shrink-0 text-amber-600 dark:text-amber-400" />
          <div className="flex-1 min-w-0">
            <TypographySmall className="font-semibold">
              {t("pendingTitle")}
            </TypographySmall>
            {invitation.inviter ? (
              <TypographyMuted className="text-sm">
                {t("invitedBy", { name: invitation.inviter.displayName })}
              </TypographyMuted>
            ) : null}
          </div>
        </div>
        <div className="mt-3 flex gap-2">
          <Button
            size="sm"
            onClick={handleAccept}
            disabled={isPending}
            className="min-h-11 flex-1 sm:flex-none"
          >
            {isPending ? tCommon("pending.accepting") : tCommon("actions.accept")}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleDecline}
            disabled={isPending}
            className="min-h-11 flex-1 sm:flex-none"
          >
            {isPending ? tCommon("pending.declining") : tCommon("actions.decline")}
          </Button>
        </div>
      </div>
    );
  }

  function acceptedText(): string {
    if (canJoinTeam) return t("acceptedGuidanceTeam");
    if (canJoinGame) return t("acceptedGuidanceIndividual");
    return t("accepted");
  }

  if (invitation.status === GameInvitationStatus.ACCEPTED) {
    return (
      <div className="mt-4 rounded-2xl border border-border bg-card px-4 py-3">
        <div className="flex items-center gap-3">
          <CheckCircle className="size-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <TypographySmall>{acceptedText()}</TypographySmall>
        </div>
      </div>
    );
  }

  return null;
}
