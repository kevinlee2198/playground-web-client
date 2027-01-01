"use client";

import { useCurrentUser, useHasNoAccount } from "@/components/auth/current-user";
import { tellCurrentTabPressed } from "@/hooks/use-current-tab-press";
import { prefersReducedMotion } from "@/hooks/use-prefers-reduced-motion";
import { useUnreadChats } from "@/features/chat/use-unread-chats";
import { Link, usePathname } from "@/i18n/navigation";
import { useSession } from "@/lib/auth-client";
import { cn } from "@/lib/utils";
import { Gamepad2, Home, MessageCircle, User } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import { TypographySmall } from "@/components/ui/typography";
import { NewCount, newCountText } from "@/components/playground/new-count";
import { useScrollDirectionContext } from "./scroll-direction-provider";

function matchesRoute(pathname: string, route: string): boolean {
  if (route === "/") return pathname === "/" || pathname === "";
  return pathname === route || pathname.startsWith(route + "/");
}

interface TabItem {
  labelKey: "nav.feed" | "nav.games" | "nav.messages" | "nav.profile";
  href: string;
  icon: typeof Home;
  alsoFor?: string[];
}

const STATIC_TABS: TabItem[] = [
  { labelKey: "nav.feed", href: "/", icon: Home },
  { labelKey: "nav.games", href: "/games", icon: Gamepad2, alsoFor: ["/group", "/league"] },
  { labelKey: "nav.messages", href: "/chat", icon: MessageCircle },
];

interface TabBarProps {
  signedInOnServer: boolean;
}

export function TabBar({ signedInOnServer }: TabBarProps): ReactNode {
  const { data: session, isPending } = useSession();
  const pathname = usePathname();
  const t = useTranslations();
  const direction = useScrollDirectionContext();
  const username = useCurrentUser()?.user?.username ?? null;
  const hasNoAccount = useHasNoAccount();
  const unreadChats = useUnreadChats();
  const [isSignedIn, setIsSignedIn] = useState(signedInOnServer);
  if (!isPending && isSignedIn !== !!session?.user) {
    setIsSignedIn(!isSignedIn);
  }

  if (!isSignedIn || hasNoAccount) return null;

  const profileHref = username != null ? `/user/${username}` : "/";

  const tabs: TabItem[] = [
    ...STATIC_TABS,
    { labelKey: "nav.profile", href: profileHref, icon: User },
  ];

  const isHidden = direction === "down";

  return (
    <nav
      data-slot="tab-bar"
      aria-label={t("nav.label")}
      className={cn(
        "in-[body:has([data-slot=account-gate])]:hidden",
        "fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 backdrop-blur-sm",
        "pb-[env(safe-area-inset-bottom)]",
        "transition-transform duration-250 ease-[cubic-bezier(0.25,0.1,0.25,1)] will-change-transform",
        isHidden ? "translate-y-full" : "translate-y-0",
        "lg:static lg:z-auto lg:border-b lg:border-t-0 lg:bg-background lg:pb-0",
        "lg:translate-y-0 lg:backdrop-blur-none lg:will-change-auto",
      )}
    >
      <div className="mx-auto flex max-w-7xl items-center lg:gap-1 lg:px-6">
        {tabs.map((tab) => {
          const isUnknownProfile = tab.labelKey === "nav.profile" && username == null;
          const isHere = !isUnknownProfile && matchesRoute(pathname, tab.href);
          const isActive = isHere || !!tab.alsoFor?.some((route) => matchesRoute(pathname, route));
          const newChats = tab.labelKey === "nav.messages" ? unreadChats : 0;
          const Icon = tab.icon;

          return (
            <Link
              key={tab.labelKey}
              href={tab.href}
              aria-current={isHere ? "page" : isActive || undefined}
              aria-label={
                newChats > 0
                  ? t("nav.messagesWithNew", { number: newCountText(newChats) })
                  : undefined
              }
              onNavigate={(event) => {
                if (isHere) {
                  event.preventDefault();
                  tellCurrentTabPressed();
                  window.scrollTo({
                    top: 0,
                    behavior: prefersReducedMotion() ? "auto" : "smooth",
                  });
                }
              }}
              className={cn(
                "relative flex min-h-11 flex-1 flex-col items-center justify-center gap-0.5 py-1.5",
                "touch-manipulation transition-colors duration-150",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                "active:scale-95 active:transition-transform active:duration-100",
                "lg:inline-flex lg:flex-none lg:flex-row lg:items-center lg:gap-0",
                "lg:px-4 lg:py-2.5 lg:text-sm lg:font-medium",
                "lg:border-b-2 lg:-mb-px",
                isActive
                  ? cn("text-primary", "lg:border-primary lg:text-primary")
                  : cn(
                      "text-muted-foreground",
                      "lg:border-transparent lg:text-muted-foreground",
                      "lg:hover:text-foreground lg:hover:border-border",
                    ),
              )}
            >
              <Icon
                size={20}
                className="lg:hidden"
                fill={isActive ? "currentColor" : "none"}
                aria-hidden="true"
              />
              <TypographySmall
                className={cn(
                  "text-[10px] leading-tight lg:text-sm",
                  isActive && "font-semibold lg:font-medium",
                )}
              >
                {t(tab.labelKey)}
              </TypographySmall>
              {newChats > 0 && (
                <NewCount
                  count={newChats}
                  className="left-1/2 top-0.5 ml-1 lg:left-full lg:top-1 lg:-ml-4"
                />
              )}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
