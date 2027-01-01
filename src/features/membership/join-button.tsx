"use client";

import { useMoveOn } from "@/components/playground/arrival";
import { Button } from "@/components/ui/button";
import { useChange } from "@/hooks/use-change";
import { useFocusTitleWhenGone } from "@/hooks/use-focus-title-when-gone";
import { signInWithKeycloak } from "@/lib/auth-client";
import { useTranslations } from "next-intl";
import { joinByLink } from "./actions";

interface JoinButtonsProps {
  token: string;
  path: string;
  canJoin: boolean;
  canBeCaptain: boolean;
}

export function JoinButtons({ token, path, canJoin, canBeCaptain }: JoinButtonsProps) {
  const t = useTranslations("membership.join");
  const moveOn = useMoveOn();
  const [isSaving, send] = useChange();
  const partRef = useFocusTitleWhenGone();

  function join(asCaptain: boolean) {
    send((owner) => joinByLink(owner, token, asCaptain), {
      worked: ({ team }) => moveOn(team ? `${path}/team/${team.id}` : path),
    });
  }

  return (
    <div ref={partRef} className="flex flex-wrap justify-center gap-3">
      {canBeCaptain ? (
        <Button
          className="min-h-11 px-8"
          disabled={isSaving}
          focusableWhenDisabled
          onClick={() => join(true)}
        >
          {t("asCaptain")}
        </Button>
      ) : null}
      {canJoin ? (
        <Button
          variant={canBeCaptain ? "outline" : "default"}
          className="min-h-11 px-8"
          disabled={isSaving}
          focusableWhenDisabled
          onClick={() => join(false)}
        >
          {t("action")}
        </Button>
      ) : null}
    </div>
  );
}

export function SignInToJoin() {
  const t = useTranslations("membership.join");

  return (
    <Button className="min-h-11 px-8" onClick={signInWithKeycloak}>
      {t("signIn")}
    </Button>
  );
}
