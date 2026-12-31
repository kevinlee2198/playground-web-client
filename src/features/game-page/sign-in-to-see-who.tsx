"use client";

import { Button } from "@/components/ui/button";
import { TypographyH4, TypographyMuted } from "@/components/ui/typography";
import { signInWithKeycloak } from "@/lib/auth-client";
import { useTranslations } from "next-intl";

export function SignInToSeeWho() {
  const t = useTranslations();

  return (
    <div className="space-y-4">
      <TypographyH4 as="h2">{t("game.participants.title")}</TypographyH4>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <TypographyMuted>{t("game.participants.signInToSeeWho")}</TypographyMuted>
        <Button variant="outline" onClick={signInWithKeycloak} className="min-h-11">
          {t("auth.signIn")}
        </Button>
      </div>
    </div>
  );
}
