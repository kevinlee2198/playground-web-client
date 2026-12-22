"use client";

import {
  addIndividualParticipant,
  removeIndividualParticipant,
} from "@/app/[locale]/game/participant-actions";
import { getParticipantName } from "@/components/game/score/participant-utils";
import { HiddenUserAvatar, UserAvatar } from "@/components/ui/user-avatar";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader } from "@/components/ui/empty";
import { TypographySmall } from "@/components/ui/typography";
import { Link } from "@/i18n/navigation";
import type {
  GameParticipant_IndividualParticipant_Fragment,
  GameParticipantFragment,
  GameUserFragment,
} from "@/graphql/game.generated";
import { isUserRef } from "@/lib/types/game";
import { cn } from "@/lib/utils";
import { UserPlus, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useTransition } from "react";
import { toast } from "@/components/ui/toast";

interface IndividualParticipantListProps {
  participants: GameParticipantFragment[];
  gameId: string;
  currentUserId: string;
  atParticipantLimit: boolean;
  canJoin: boolean;
  canLeave: boolean;
  canManageParticipants: boolean;
}

export function IndividualParticipantList({
  participants,
  gameId,
  currentUserId,
  atParticipantLimit,
  canJoin,
  canLeave,
  canManageParticipants,
}: IndividualParticipantListProps) {
  const t = useTranslations();
  const [isPending, startTransition] = useTransition();

  const listedParticipants = participants.filter(
    (p): p is GameParticipant_IndividualParticipant_Fragment & {
      participant: GameUserFragment | null;
    } =>
      p.__typename === "IndividualParticipant" &&
      p.participant?.__typename !== "GuestParticipant",
  );

  const currentUserParticipant = listedParticipants.find(
    (p) => isUserRef(p.participant) && p.participant.id === currentUserId,
  );

  const names = listedParticipants.map((participant) =>
    getParticipantName(participant, t),
  );

  const showJoinButton =
    !atParticipantLimit && !currentUserParticipant && canJoin;

  function handleJoinGame(): void {
    startTransition(async () => {
      const result = await addIndividualParticipant({
        gameId,
        userId: currentUserId,
      });

      if (result.success) {
        toast.add({ title: t("game.success.participantAdded"), type: "success" });
      } else {
        toast.add({ title: result.message || t("game.errors.participantError"), type: "error" });
      }
    });
  }

  function handleRemoveParticipant(participantId: string): void {
    startTransition(async () => {
      const result = await removeIndividualParticipant({
        id: participantId,
      });

      if (result.success) {
        toast.add({ title: t("game.success.participantRemoved"), type: "success" });
      } else {
        toast.add({ title: result.message || t("game.errors.participantError"), type: "error" });
      }
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        {currentUserParticipant && canLeave && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => handleRemoveParticipant(currentUserParticipant.id)}
            disabled={isPending}
          >
            {t("game.participants.leaveGame")}
          </Button>
        )}
        {showJoinButton && (
          <Button
            variant="default"
            size="sm"
            onClick={handleJoinGame}
            disabled={isPending}
          >
            <UserPlus className="mr-2 h-4 w-4" />
            {t("game.participants.joinGame")}
          </Button>
        )}
      </div>

      {listedParticipants.length === 0 ? (
        <Empty className="border-none">
          <EmptyHeader>
            <EmptyDescription>
              {t("game.participants.noParticipants")}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div
          className={cn(
            listedParticipants.length === 2
              ? "grid grid-cols-1 md:grid-cols-2 gap-4"
              : "flex flex-col gap-4",
          )}
        >
          {listedParticipants.map((participant, index) => {
            const who = participant.participant;
            const user = isUserRef(who) ? who : null;
            const name = names[index];
            const removeLabel =
              names.indexOf(name) === names.lastIndexOf(name)
                ? `${t("game.participants.removeMember")} ${name}`
                : t("game.participants.removeMemberAt", {
                    name,
                    position: index + 1,
                    count: names.length,
                  });

            return (
              <div
                key={participant.id}
                className={cn(
                  "relative bg-card rounded-xl shadow-card p-4",
                  "flex items-center gap-3",
                  "focus-within:ring-2 focus-within:ring-ring",
                  user &&
                    "motion-safe:hover:shadow-card-hover motion-safe:hover:-translate-y-0.5 transition-[transform,box-shadow]",
                )}
              >
                {user ? (
                  <UserAvatar user={user} size="lg" loading="lazy" />
                ) : who ? (
                  <HiddenUserAvatar size="lg" />
                ) : null}

                <TypographySmall
                  className={cn(
                    "font-semibold truncate min-w-0 flex-1",
                    !user && "text-muted-foreground",
                  )}
                >
                  {user ? (
                    <Link
                      href={`/user/${user.username}`}
                      className="after:absolute after:inset-0 after:z-[1] text-foreground hover:text-primary transition-colors focus-visible:outline-none"
                    >
                      {name}
                    </Link>
                  ) : (
                    name
                  )}
                </TypographySmall>

                {canManageParticipants && (
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => handleRemoveParticipant(participant.id)}
                    disabled={isPending}
                    aria-label={removeLabel}
                    className="relative z-10 min-h-11 min-w-11 shrink-0"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
