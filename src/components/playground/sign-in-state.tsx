"use client";

import { Button } from "@/components/ui/button";
import { TypographyH1 } from "@/components/ui/typography";
import { signInWithKeycloak } from "@/lib/auth-client";
import { focusHeading } from "@/lib/focus-heading";
import { useTranslations } from "next-intl";
import { useId, useLayoutEffect, useState } from "react";

function focusedElement() {
  return typeof document === "undefined" ? null : document.activeElement;
}

export function SignInState() {
  const t = useTranslations();
  const headingId = useId();
  const [focusedBefore] = useState(focusedElement);

  useLayoutEffect(() => {
    if (focusedBefore && !focusedBefore.checkVisibility()) focusHeading(headingId);
  }, [focusedBefore, headingId]);

  return (
    <section
      data-slot="sign-in-state"
      aria-labelledby={headingId}
      className="flex min-h-[50vh] flex-col items-center justify-center px-4"
    >
      <TypographyH1 id={headingId} className="mb-6 text-3xl">
        {t("common.errors.signInToSee")}
      </TypographyH1>
      <Button onClick={signInWithKeycloak}>{t("auth.signIn")}</Button>
    </section>
  );
}
