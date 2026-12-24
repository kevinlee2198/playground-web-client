"use client";

import { PagePrompt } from "@/components/playground/page-prompt";
import { useTranslations } from "next-intl";

export function SigningOut({ logoutUrl }: { logoutUrl: string }) {
  const t = useTranslations();

  return (
    <PagePrompt
      slot="signing-out"
      title={t("auth.signingOut")}
      action={t("common.actions.retry")}
      onAction={() => {
        window.location.href = logoutUrl;
      }}
      alwaysTakesFocus
    />
  );
}
