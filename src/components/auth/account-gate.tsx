"use client";

import { PagePrompt } from "@/components/playground/page-prompt";
import { toast } from "@/components/ui/toast";
import { AccountState } from "@/graphql/enums.generated";
import { focusPageTitleIfLost } from "@/lib/focus-heading";
import { signOutEverywhere } from "@/lib/sign-out";
import { isLeaving } from "@/lib/who-is-here";
import { useTranslations } from "next-intl";
import dynamic from "next/dynamic";
import { useLayoutEffect, useRef, useState } from "react";
import { useSayNoAccount } from "./current-user";
import { usePageSubject } from "./page-person";

const BirthDateQuestion = dynamic(() =>
  import("./birth-date-question").then((module) => module.BirthDateQuestion),
);

interface AccountGateProps {
  state: Exclude<AccountState, "ACTIVE">;
}

export function AccountGate({ state }: AccountGateProps) {
  const t = useTranslations();
  const person = usePageSubject();
  const [answeredState, setAnsweredState] = useState<AccountState | null>(null);
  const isTooYoung = answeredState === AccountState.SIGN_IN_ENDED;
  const gateRef = useRef<HTMLDivElement>(null);
  useSayNoAccount();

  useLayoutEffect(() => {
    const gate = gateRef.current;
    return () => {
      queueMicrotask(() => {
        if (!gate?.isConnected) focusPageTitleIfLost();
      });
    };
  }, []);

  async function signOut() {
    if (isLeaving() || (await signOutEverywhere(person))) return;
    toast.add({ title: t("auth.signOutFailed"), type: "error" });
  }

  function content() {
    if (!isTooYoung && state === AccountState.NEEDS_BIRTH_DATE) {
      return <BirthDateQuestion onAnswered={setAnsweredState} onSignOut={signOut} />;
    }
    return (
      <PagePrompt
        slot="sign-in-ended"
        title={isTooYoung ? t("account.tooYoung") : t("account.signInEnded")}
        action={t("common.actions.ok")}
        onAction={signOut}
        alwaysTakesFocus={isTooYoung}
      />
    );
  }

  return (
    <div ref={gateRef} data-slot="account-gate">
      {content()}
    </div>
  );
}
