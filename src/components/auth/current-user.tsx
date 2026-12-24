"use client";

import type { CurrentUserQuery } from "@/app/api/read/current-user/current-user.generated";
import { readCurrentUser } from "@/app/api/read/current-user/read-current-user";
import { useSession } from "@/lib/auth-client";
import { recheck } from "@/lib/who-is-here";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

type CurrentUser = CurrentUserQuery["me"];

interface CurrentUserRead {
  sessionUserId: string;
  user: CurrentUser | null;
}

const CurrentUserContext = createContext<CurrentUserRead | null>(null);

export function useCurrentUser(): CurrentUserRead | null {
  return useContext(CurrentUserContext);
}

export function CurrentUserProvider({ children }: { children: ReactNode }): ReactNode {
  const { data: session } = useSession();
  const [lastRead, setLastRead] = useState<CurrentUserRead | null>(null);
  const sessionUser = session?.user;

  useEffect(() => {
    if (!sessionUser) return;
    const sessionUserId = sessionUser.id;
    let isStale = false;

    void readCurrentUser({}).then((result) => {
      if (isStale) return;
      switch (result.kind) {
        case "loaded":
          setLastRead({ sessionUserId, user: result.data });
          break;
        case "signIn":
          recheck();
          break;
        case "notFound":
        case "failed":
          setLastRead((last) =>
            last?.sessionUserId === sessionUserId ? last : { sessionUserId, user: null },
          );
          break;
      }
    });

    return () => {
      isStale = true;
    };
  }, [sessionUser]);

  return (
    <CurrentUserContext value={lastRead?.sessionUserId === sessionUser?.id ? lastRead : null}>
      {children}
    </CurrentUserContext>
  );
}
