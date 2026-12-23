"use client";

import { Button } from "@/components/ui/button";
import { TypographyMuted } from "@/components/ui/typography";
import { signInWithKeycloak } from "@/lib/auth-client";
import { SHOW_RETRYING_AFTER_MS } from "@/lib/graphql/live-timing";
import type { LiveState } from "@/lib/graphql/subscribe-live";
import { cn } from "@/lib/utils";
import { WifiOff } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

function useIsRetryingLong(isRetrying: boolean): boolean {
  const [isLong, setIsLong] = useState(false);

  useEffect(() => {
    if (!isRetrying) return;
    const timer = setTimeout(() => setIsLong(true), SHOW_RETRYING_AFTER_MS);
    return () => {
      clearTimeout(timer);
      setIsLong(false);
    };
  }, [isRetrying]);

  return isRetrying && isLong;
}

interface NotLiveProps {
  state: LiveState;
  isSignedIn: boolean;
}

export function NotLive({ state, isSignedIn }: NotLiveProps) {
  const t = useTranslations();
  const isRetryingLong = useIsRetryingLong(state.status === "retrying");
  const isStopped = state.status === "stopped";
  const needsSignIn = isStopped && state.reason === "signIn";

  function text(): string | null {
    if (needsSignIn) return t("common.live.signIn");
    if (isStopped) return t("common.live.stopped");
    return isRetryingLong ? t("common.live.reconnecting") : null;
  }

  const shown = text();

  return (
    <div
      className={cn(
        shown !== null &&
          "mb-4 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-border bg-muted px-4 py-2",
      )}
    >
      <div role="status" className={cn(shown !== null && "flex min-h-9 items-center gap-2")}>
        {shown !== null ? (
          <>
            <WifiOff aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
            <TypographyMuted>{shown}</TypographyMuted>
          </>
        ) : null}
      </div>
      {isStopped ? (
        <div className="ml-auto flex flex-wrap gap-2">
          {needsSignIn ? null : (
            <Button variant="outline" size="sm" onClick={() => window.location.reload()}>
              {t("common.live.reload")}
            </Button>
          )}
          {needsSignIn || !isSignedIn ? (
            <Button variant="outline" size="sm" onClick={signInWithKeycloak}>
              {t("auth.signIn")}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
