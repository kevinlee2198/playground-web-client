"use client";

import { useHasNoAccount } from "@/components/auth/current-user";
import { Link } from "@/i18n/navigation";
import { useSession } from "@/lib/auth-client";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { useState } from "react";
import AuthButton from "./auth-button";
import { NotificationBell } from "@/features/notifications/notification-bell";
import { MobileSearchOverlay } from "@/features/search/mobile-search-overlay";
import { NavbarSearch } from "@/features/search/navbar-search";
import { Button } from "@/components/ui/button";
import { buttonVariants } from "@/components/ui/button-variants";
import { TypographyH1 } from "@/components/ui/typography";
import { cn } from "@/lib/utils";
import { Search } from "lucide-react";

export function Navbar() {
  const t = useTranslations();
  const { data: session } = useSession();
  const hasNoAccount = useHasNoAccount();
  const [searchOpen, setSearchOpen] = useState(false);

  return (
    <nav className="relative z-40 w-full border-b bg-background/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-7xl items-center px-6">
        <Link href="/" className="mr-4 flex items-center gap-2">
          <Image
            src="/playground-logo.svg"
            width="30"
            height="30"
            alt="Playground Logo"
          />
          <TypographyH1 className="text-lg">{t("common.title")}</TypographyH1>
        </Link>

        <div className="mx-auto hidden lg:block">
          <NavbarSearch />
        </div>

        <div className="ml-auto flex items-center gap-2">
          {session?.user && !hasNoAccount && (
            <Link
              href="/game"
              className={cn(buttonVariants({ variant: "default" }), "hidden lg:inline-flex")}
            >
              {t("game.actions.create")}
            </Link>
          )}
          <Button
            variant="ghost"
            size="icon"
            className="min-h-11 min-w-11 lg:hidden"
            onClick={() => setSearchOpen(true)}
            aria-label={t("search.openSearch")}
          >
            <Search />
          </Button>
          <NotificationBell key={session?.session.id} />
          <AuthButton />
        </div>
      </div>

      <MobileSearchOverlay open={searchOpen} onOpenChange={setSearchOpen} />
    </nav>
  );
}
