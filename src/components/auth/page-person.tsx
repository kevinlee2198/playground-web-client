"use client";

import { useSession } from "@/lib/auth-client";
import {
  announcePagePerson,
  isLeaving,
  leavePage,
  mustLeave,
  noteDueIn,
  recheck,
  useUnfinishedLogout,
} from "@/lib/who-is-here";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { PageOutOfDate } from "./page-out-of-date";
import { SigningOut } from "./signing-out";

const PageSubjectContext = createContext<string | null>(null);

export const PageSubjectProvider = PageSubjectContext.Provider;

export function usePageSubject(): string | null {
  return useContext(PageSubjectContext);
}

interface PagePersonProps {
  subject: string | null;
  children: ReactNode;
}

export function PagePerson({ subject, children }: PagePersonProps): ReactNode {
  const { data: here, error, isPending, isRefetching } = useSession();
  const unfinishedLogout = useUnfinishedLogout();
  const [isOutOfDate, setIsOutOfDate] = useState(false);
  const hasAnswer = !isPending && !isRefetching && !error;

  useEffect(() => {
    if (!hasAnswer) return;
    let isOver = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function compare() {
      if (isLeaving()) return;
      const isWrongPage = await mustLeave(subject, here);
      if (isOver) return;
      const wait = isWrongPage ? leavePage(subject, here) : noteDueIn(subject);
      if (wait === "cannotLoad") setIsOutOfDate(true);
      else if (wait !== null) timer = setTimeout(compare, wait);
    }

    void compare();
    return () => {
      isOver = true;
      clearTimeout(timer);
    };
  }, [hasAnswer, here, subject]);

  useEffect(announcePagePerson, []);

  useEffect(() => {
    if (subject === null) return;
    window.addEventListener("focus", recheck);
    return () => window.removeEventListener("focus", recheck);
  }, [subject]);

  function content() {
    if (unfinishedLogout !== null) return <SigningOut logoutUrl={unfinishedLogout} />;
    return isOutOfDate ? <PageOutOfDate /> : children;
  }

  return (
    <PageSubjectProvider value={subject}>
      {content()}
    </PageSubjectProvider>
  );
}
