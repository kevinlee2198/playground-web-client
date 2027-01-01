"use client";

import { ChangeQuestion } from "@/components/playground/change-question";
import { ShareText } from "@/components/playground/share-text";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { CommunityRefInput } from "@/graphql/inputs.generated";
import { useChange } from "@/hooks/use-change";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { revokeInviteLink, shareInviteLink } from "./actions";

export function ShareLink({ community }: { community: CommunityRefInput }) {
  const t = useTranslations("membership.link");
  const [isSaving, send] = useChange();
  const [link, setLink] = useState({ id: "", token: "" });
  const [asked, setAsked] = useState<"share" | "end" | null>(null);
  const endRef = useRef<HTMLButtonElement>(null);

  return (
    <>
      <Button
        variant="outline"
        className="min-h-11"
        disabled={isSaving}
        focusableWhenDisabled
        onClick={() =>
          send((owner) => shareInviteLink(owner, community), {
            worked: ({ inviteLink, token }) => {
              setLink({ id: inviteLink.id, token });
              setAsked("share");
            },
          })
        }
      >
        {t("share")}
      </Button>

      <Dialog open={asked !== null} onOpenChange={() => setAsked(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("share")}</DialogTitle>
            <DialogDescription>{t("description")}</DialogDescription>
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
            <ShareText text={t("text")} path={`/join/${link.token}`} variant="default" />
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
