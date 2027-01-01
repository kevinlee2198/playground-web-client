"use client";

import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { getPathname } from "@/i18n/navigation";
import { Copy, Share2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

interface ShareTextProps {
  text: string;
  path: string;
  variant?: "ghost" | "default";
}

function useAddressOf(path: string) {
  const locale = useLocale();
  return () => window.location.origin + getPathname({ href: path, locale });
}

function useCopy() {
  const t = useTranslations("common");

  return async (text: string) => {
    await navigator.clipboard.writeText(text);
    toast.add({ title: t("success.linkCopied"), type: "success" });
  };
}

export function ShareText({ text, path, variant = "ghost" }: ShareTextProps) {
  const t = useTranslations("common");
  const address = useAddressOf(path);
  const copy = useCopy();

  async function share(): Promise<void> {
    const url = address();
    try {
      if (navigator.share) {
        await navigator.share({ text, url });
        return;
      }
      await copy(`${text} ${url}`);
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

export function CopyLink({ path }: { path: string }) {
  const t = useTranslations("common");
  const address = useAddressOf(path);
  const copy = useCopy();

  return (
    <Button
      variant="outline"
      className="min-h-11"
      onClick={() =>
        copy(address()).catch(() => toast.add({ title: t("outcomes.failed"), type: "error" }))
      }
    >
      <Copy data-icon="inline-start" aria-hidden="true" />
      {t("actions.copyLink")}
    </Button>
  );
}
