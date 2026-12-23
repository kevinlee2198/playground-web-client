"use client";

import { Button } from "@/components/ui/button";
import { signInWithKeycloak, signOut, useSession } from "@/lib/auth-client";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { UserAvatarMenu } from "../playground/user-avatar-menu";
import { Skeleton } from "../ui/skeleton";
import { TypographyP } from "../ui/typography";
import { fetchCurrentUser } from "./actions";

interface CurrentUser {
  username: string;
  firstName: string;
  lastName: string;
  email: string;
}

interface CurrentUserRead {
  sessionUserId: string;
  user: CurrentUser | null;
}

export default function AuthButton() {
  const t = useTranslations();
  const session = useSession();
  const [lastRead, setLastRead] = useState<CurrentUserRead | null>(null);
  const sessionUser = session?.data?.user;

  useEffect(() => {
    if (!sessionUser) return;
    const sessionUserId = sessionUser.id;
    let isStale = false;

    function keepLastUser() {
      setLastRead((last) =>
        last?.sessionUserId === sessionUserId ? last : { sessionUserId, user: null },
      );
    }

    fetchCurrentUser().then(
      (result) => {
        if (isStale) return;
        switch (result.status) {
          case "authenticated":
            setLastRead({ sessionUserId, user: result.user });
            break;
          case "unauthenticated":
            signOut();
            break;
          case "error":
            keepLastUser();
            break;
        }
      },
      () => {
        if (!isStale) keepLastUser();
      },
    );

    return () => {
      isStale = true;
    };
  }, [sessionUser]);

  if (session.isPending) {
    return (
      <div className="flex items-center gap-3">
        <Skeleton className="h-9 w-9 rounded-full" />
      </div>
    );
  }

  if (!sessionUser) {
    return (
      <Button onClick={signInWithKeycloak}>
        <TypographyP as="span">{t("auth.signIn")}</TypographyP>
      </Button>
    );
  }

  if (lastRead?.sessionUserId !== sessionUser.id) {
    return (
      <div className="flex items-center gap-3">
        <Skeleton className="h-9 w-9 rounded-full" />
      </div>
    );
  }

  const { user: currentUser } = lastRead;
  const { name, email } = sessionUser;

  return (
    <UserAvatarMenu
      user={
        currentUser
          ? {
              username: currentUser.username,
              name: `${currentUser.firstName} ${currentUser.lastName}`,
              email: currentUser.email,
            }
          : { name, email }
      }
    />
  );
}
