"use client";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Link } from "@/i18n/navigation";
import { ChevronDown } from "lucide-react";
import { useTranslations } from "next-intl";

export function StartMenu() {
  const t = useTranslations("leagues.start");

  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="outline" className="min-h-11" />}>
        {t("action")}
        <ChevronDown data-icon="inline-end" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuItem render={<Link href="/group/new" />}>{t("group")}</DropdownMenuItem>
        <DropdownMenuItem render={<Link href="/league/new" />}>{t("league")}</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
