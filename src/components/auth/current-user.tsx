"use client";

import type { CurrentUserQuery } from "@/components/auth/reads/current-user.generated";
import { readCurrentUser } from "@/components/auth/reads/read-current-user";
import { useSession } from "@/lib/auth-client";
import { recheck } from "@/lib/who-is-here";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

type CurrentUser = CurrentUserQuery["me"];

interface CurrentUserRead {
  sessionUserId: string;
  user: CurrentUser | null;
  hasNoAccount: boolean;
}

const CurrentUserContext = createContext<CurrentUserRead | null>(null);
const SayNoAccountContext = createContext<(isSaid: boolean) => void>(() => {});

export function useCurrentUser(): CurrentUserRead | null {
  return useContext(CurrentUserContext);
}

export function useHasNoAccount(): boolean {
  return useCurrentUser()?.hasNoAccount ?? false;
}

export function useSayNoAccount(): void {
  const say = useContext(SayNoAccountContext);
  useEffect(() => {
    say(true);
    return () => say(false);
  }, [say]);
}

export function CurrentUserProvider({ children }: { children: ReactNode }): ReactNode {
  const { data: session } = useSession();
  const [lastRead, setLastRead] = useState<CurrentUserRead | null>(null);
  const [pageSaysNoAccount, setPageSaysNoAccount] = useState(false);
  const sessionUser = session?.user;

  useEffect(() => {
    if (!sessionUser || pageSaysNoAccount) return;
    const sessionUserId = sessionUser.id;
    let isStale = false;

    void readCurrentUser({}).then((result) => {
      if (isStale) return;
      switch (result.kind) {
        case "loaded":
          setLastRead({ sessionUserId, user: result.data, hasNoAccount: !result.data });
          break;
        case "signIn":
          recheck();
          break;
        case "notFound":
        case "failed":
          setLastRead((last) =>
            last?.sessionUserId === sessionUserId
              ? last
              : { sessionUserId, user: null, hasNoAccount: false },
          );
          break;
      }
    });

    return () => {
      isStale = true;
    };
  }, [sessionUser, pageSaysNoAccount]);

  function currentRead(): CurrentUserRead | null {
    if (!sessionUser) return null;
    if (pageSaysNoAccount) return { sessionUserId: sessionUser.id, user: null, hasNoAccount: true };
    return lastRead?.sessionUserId === sessionUser.id ? lastRead : null;
  }

  return (
    <SayNoAccountContext value={setPageSaysNoAccount}>
      <CurrentUserContext value={currentRead()}>{children}</CurrentUserContext>
    </SayNoAccountContext>
  );
}
