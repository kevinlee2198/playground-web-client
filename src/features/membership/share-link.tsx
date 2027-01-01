"use client";

import { ChangeQuestion } from "@/components/playground/change-question";
import { CopyLink, ShareText } from "@/components/playground/share-text";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { InviteLinkPlaceInput } from "@/graphql/inputs.generated";
import { useChange } from "@/hooks/use-change";
import { Link2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { revokeInviteLink, shareInviteLink } from "./actions";

interface ShareLinkProps {
  place: InviteLinkPlaceInput;
  team?: string;
}

export function ShareLink({ place, team }: ShareLinkProps) {
  const t = useTranslations("membership.link");
  const [isSaving, send] = useChange();
  const [link, setLink] = useState({ id: "", token: "" });
  const [asked, setAsked] = useState<"share" | "end" | null>(null);
  const endRef = useRef<HTMLButtonElement>(null);
  const path = `/join/${link.token}`;

  return (
    <>
      <Button
        variant={team ? "ghost" : "outline"}
        size={team ? "icon" : "default"}
        className="min-h-11 min-w-11"
        disabled={isSaving}
        focusableWhenDisabled
        aria-label={team && t("shareTeam", { team })}
        onClick={() =>
          send((owner) => shareInviteLink(owner, place), {
            worked: ({ inviteLink, token }) => {
              setLink({ id: inviteLink.id, token });
              setAsked("share");
            },
          })
        }
      >
        {team ? <Link2 aria-hidden="true" /> : t("share")}
      </Button>

      <Dialog open={asked !== null} onOpenChange={() => setAsked(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("share")}</DialogTitle>
            <DialogDescription>
              {team ? t("teamDescription", { team }) : t("description")}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              ref={endRef}
              variant="destructive"
              className="min-h-11"
              onClick={() => setAsked("end")}
            >
              {t("end")}
            </Button>
            <CopyLink path={path} />
            <ShareText
              text={team ? t("teamText", { team }) : t("text")}
              path={path}
              variant="default"
            />
          </DialogFooter>

          <ChangeQuestion
            open={asked === "end"}
            onOpenChange={() => setAsked("share")}
            title={t("endTitle")}
            description={t("endDescription")}
            confirmLabel={t("end")}
            confirmVariant="destructive"
            onConfirm={() =>
              send((owner) => revokeInviteLink(owner, link.id), { worked: () => setAsked(null) })
            }
            isSending={isSaving}
            finalFocus={() => endRef.current}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}
