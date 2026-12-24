"use client";

import { signInWithKeycloak } from "@/lib/auth-client";
import { useTranslations } from "next-intl";
import { PagePrompt } from "./page-prompt";

export function SignInState() {
  const t = useTranslations();

  return (
    <PagePrompt
      slot="sign-in-state"
      title={t("common.errors.signInToSee")}
      action={t("auth.signIn")}
      onAction={signInWithKeycloak}
    />
  );
}
