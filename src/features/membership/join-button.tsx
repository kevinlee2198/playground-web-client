"use client";

import { expectArrival, useMoveOn } from "@/components/playground/arrival";
import { Button } from "@/components/ui/button";
import { useChange } from "@/hooks/use-change";
import { signInWithKeycloak } from "@/lib/auth-client";
import { useTranslations } from "next-intl";
import { joinByLink } from "./actions";

export function JoinButton({ token, path }: { token: string; path: string }) {
  const t = useTranslations("membership.join");
  const moveOn = useMoveOn();
  const [isSaving, send] = useChange();

  function join() {
    send((owner) => joinByLink(owner, token), {
      worked: () => moveOn(path),
      readAgain: expectArrival,
    });
  }

  return (
    <Button className="min-h-11 px-8" disabled={isSaving} focusableWhenDisabled onClick={join}>
      {t("action")}
    </Button>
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
