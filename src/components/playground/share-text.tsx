"use client";

import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { getPathname } from "@/i18n/navigation";
import { Share2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

interface ShareTextProps {
  text: string;
  path: string;
  variant?: "ghost" | "default";
}

export function ShareText({ text, path, variant = "ghost" }: ShareTextProps) {
  const t = useTranslations("common");
  const locale = useLocale();

  async function share(): Promise<void> {
    const url = window.location.origin + getPathname({ href: path, locale });
    try {
      if (navigator.share) {
        await navigator.share({ text, url });
        return;
      }
      await navigator.clipboard.writeText(`${text} ${url}`);
      toast.add({ title: t("success.linkCopied"), type: "success" });
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      toast.add({ title: t("outcomes.failed"), type: "error" });
    }
  }

  return (
    <Button variant={variant} onClick={share} className="min-h-11">
      <Share2 data-icon="inline-start" aria-hidden="true" />
      {t("actions.share")}
    </Button>
  );
}
