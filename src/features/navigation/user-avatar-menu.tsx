"use client";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { readDecidesReports } from "@/features/report/reads/read-decides-reports";
import { Flag, LogOut, Settings, User } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState, type RefObject } from "react";
import { Link } from "@/i18n/navigation";

interface UserAvatarMenuProps {
  buttonRef: RefObject<HTMLButtonElement | null>;
  onSignOut: () => void;
  onlySignsOut: boolean;
  user: {
    username?: string;
    name?: string | null;
    email?: string | null;
    profilePictureUrl?: string | null;
  };
}

export function UserAvatarMenu({
  buttonRef,
  onSignOut,
  onlySignsOut,
  user,
}: UserAvatarMenuProps) {
  const t = useTranslations();
  const [isOpen, setIsOpen] = useState(false);
  const [decidesReports, setDecidesReports] = useState(false);
  const close = () => setIsOpen(false);

  useEffect(() => {
    if (onlySignsOut) return;
    void readDecidesReports({}).then((result) => {
      if (result.kind === "loaded") setDecidesReports(result.data);
    });
  }, [onlySignsOut]);

  const getInitials = (): string => {
    if (user.name) {
      const parts = user.name.split(" ");
      if (parts.length >= 2) {
        return `${parts[0].charAt(0)}${parts[1].charAt(0)}`.toUpperCase();
      }
      return user.name.charAt(0).toUpperCase();
    }
    if (user.email) {
      return user.email.charAt(0).toUpperCase();
    }
    return "U";
  };

  return (
    <DropdownMenu open={isOpen} onOpenChange={setIsOpen}>
      <DropdownMenuTrigger
        render={
          <button
            ref={buttonRef}
            aria-label={t("auth.accountMenu")}
            className="rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            <Avatar className="h-9 w-9 cursor-pointer">
              <AvatarImage
                src={user.profilePictureUrl ?? undefined}
                alt={user.name ?? "User"}
              />
              <AvatarFallback>{getInitials()}</AvatarFallback>
            </Avatar>
          </button>
        }
      />
      <DropdownMenuContent align="end" className="w-48">
        {onlySignsOut ? null : (
          <>
            {user.username ? (
              <DropdownMenuItem
                closeOnClick={false}
                render={<Link href={`/user/${user.username}`} onNavigate={close} />}
              >
                <User className="mr-2 h-4 w-4" />
                {t("profile.viewProfile")}
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuItem
              closeOnClick={false}
              render={<Link href="/settings" onNavigate={close} />}
            >
              <Settings className="mr-2 h-4 w-4" />
              {t("profile.settings")}
            </DropdownMenuItem>
            {decidesReports ? (
              <DropdownMenuItem
                closeOnClick={false}
                render={<Link href="/reports" onNavigate={close} />}
              >
                <Flag className="mr-2 h-4 w-4" />
                {t("report.staff.title")}
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuSeparator />
          </>
        )}
        <DropdownMenuItem
          onClick={onSignOut}
          className="flex items-center text-destructive focus:text-destructive"
        >
          <LogOut className="mr-2 h-4 w-4" />
          {t("auth.signOut")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
