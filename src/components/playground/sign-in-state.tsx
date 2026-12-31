"use client";

import { signInWithKeycloak } from "@/lib/auth-client";
import { useTranslations } from "next-intl";
import { PagePrompt } from "./page-prompt";

export function SignInState({ title }: { title?: string }) {
  const t = useTranslations();

  return (
    <PagePrompt
      slot="sign-in-state"
      title={title ?? t("common.errors.signInToSee")}
      action={t("auth.signIn")}
      onAction={signInWithKeycloak}
    />
  );
}
