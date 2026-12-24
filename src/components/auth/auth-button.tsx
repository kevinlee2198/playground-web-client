"use client";

import { Button } from "@/components/ui/button";
import { signInWithKeycloak, useSession } from "@/lib/auth-client";
import { signOutEverywhere } from "@/lib/sign-out";
import {
  askWhoIsHere,
  isLeaving as isTabLeaving,
  recheck,
  setLeaving,
  type Here,
  useHasPagePerson,
  useIsLeaving,
  useUnfinishedLogout,
} from "@/lib/who-is-here";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { UserAvatarMenu } from "../playground/user-avatar-menu";
import { Skeleton } from "../ui/skeleton";
import { toast } from "../ui/toast";
import { TypographyMuted, TypographyP } from "../ui/typography";
import { fetchCurrentUser } from "./actions";

const SIGN_OUT_FAILED_TOAST = "sign-out-failed";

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

function focusUnlessTaken(button: HTMLButtonElement | null) {
  if (document.activeElement === document.body) button?.focus();
}

export default function AuthButton() {
  const t = useTranslations();
  const session = useSession();
  const isLeaving = useIsLeaving();
  const [lastRead, setLastRead] = useState<CurrentUserRead | null>(null);
  const unfinishedLogout = useUnfinishedLogout();
  const hasPagePerson = useHasPagePerson();
  const [hasAnswer, setHasAnswer] = useState(false);
  const [signOutStep, setSignOutStep] = useState<"running" | "failed" | null>(null);
  const [failure, setFailure] = useState<{ sessionId: string } | null>(null);
  const barButton = useRef<HTMLButtonElement>(null);
  const returnsFocus = useRef(false);
  const sessionUser = session?.data?.user;
  const sessionId = session?.data?.session.id;
  const isSignedIn = !!sessionUser;
  const logoutUrl = hasPagePerson ? null : unfinishedLogout;
  const offersLogout = logoutUrl !== null;
  const isSigningOut = isLeaving && signOutStep === "running";
  if (!session.isPending && !hasAnswer) setHasAnswer(true);
  if (!isLeaving && signOutStep === "running") setSignOutStep(null);

  useEffect(() => {
    if (!returnsFocus.current) return;
    focusUnlessTaken(barButton.current);
    returnsFocus.current = isSignedIn && document.activeElement === barButton.current;
  }, [signOutStep, isSignedIn]);

  useEffect(() => {
    if (offersLogout) focusUnlessTaken(barButton.current);
  }, [offersLogout]);

  useEffect(() => {
    if (failure && sessionId && sessionId !== failure.sessionId) {
      toast.close(SIGN_OUT_FAILED_TOAST);
    }
  }, [failure, sessionId]);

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
            recheck();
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

  async function signOut(shown: Here, isRetry = false) {
    if (isTabLeaving()) return;
    setSignOutStep("running");
    if (isRetry) {
      setLeaving(true);
      const here = await askWhoIsHere();
      if (here && here.session.id !== shown.session.id) {
        setLeaving(false);
        toast.close(SIGN_OUT_FAILED_TOAST);
        recheck();
        return;
      }
    }
    if (await signOutEverywhere(shown.subject)) {
      toast.close(SIGN_OUT_FAILED_TOAST);
      return;
    }
    returnsFocus.current = true;
    setSignOutStep("failed");
    setFailure({ sessionId: shown.session.id });
    toast.add({
      id: SIGN_OUT_FAILED_TOAST,
      title: t("auth.signOutFailed"),
      type: "error",
      timeout: 0,
      actionProps: {
        children: t("common.actions.retry"),
        onClick: () => void signOut(shown, true),
      },
    });
  }

  function content() {
    if (logoutUrl !== null) {
      return (
        <Button
          ref={barButton}
          onClick={() => {
            window.location.href = logoutUrl;
          }}
        >
          <TypographyP as="span" className="max-[399px]:hidden">
            {t("common.actions.retry")}
          </TypographyP>
          <TypographyP as="span" className="min-[400px]:hidden">
            {t("auth.signOut")}
          </TypographyP>
        </Button>
      );
    }

    if (isLeaving || !hasAnswer) return <Skeleton className="h-9 w-9 rounded-full" />;

    if (!session.data) {
      return (
        <Button ref={barButton} onClick={signInWithKeycloak}>
          <TypographyP as="span">{t("auth.signIn")}</TypographyP>
        </Button>
      );
    }

    if (lastRead?.sessionUserId !== session.data.user.id) {
      return <Skeleton className="h-9 w-9 rounded-full" />;
    }

    const { user: currentUser } = lastRead;
    const shown = session.data;
    const { name, email } = shown.user;

    return (
      <UserAvatarMenu
        buttonRef={barButton}
        onSignOut={() => signOut(shown)}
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

  return (
    <div
      className="flex items-center gap-3"
      onBlur={() => {
        returnsFocus.current = false;
      }}
    >
      <div role="status" className={offersLogout ? "max-[399px]:sr-only" : "sr-only"}>
        {isSigningOut ? <TypographyMuted>{t("auth.signingOut")}</TypographyMuted> : null}
      </div>
      {content()}
    </div>
  );
}
