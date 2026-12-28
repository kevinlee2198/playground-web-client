"use client";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { useChange } from "@/hooks/use-change";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { cancelFollowRequest, followUser, unfollowUser } from "./actions";
import type { FollowStateFragment } from "./follow-button.generated";

export type Follow = Pick<FollowStateFragment, "viewerFollowsUser" | "viewerSentFollowRequest">;

const FOLLOWING: Follow = { viewerFollowsUser: true, viewerSentFollowRequest: null };
const NOT_FOLLOWING: Follow = { viewerFollowsUser: false, viewerSentFollowRequest: null };

export function useFollow(user: Follow): [follow: Follow, setFollow: (now: Follow) => void] {
  const [shown, setShown] = useState({ of: user, now: user });
  if (shown.of !== user) setShown({ of: user, now: user });
  return [shown.now, (now) => setShown(({ of }) => ({ of, now }))];
}

interface FollowButtonProps {
  user: FollowStateFragment;
  onFollowChange?: (follow: Follow) => void;
  readAgain?: () => void;
}

export function FollowButton({ user, onFollowChange, readAgain }: FollowButtonProps) {
  const t = useTranslations("follow");
  const [isPending, send] = useChange();
  const [{ viewerFollowsUser, viewerSentFollowRequest }, setFollow] = useFollow(user);
  const [isHovered, setIsHovered] = useState(false);
  const [announcement, setAnnouncement] = useState("");

  const { displayName } = user;

  useEffect(() => {
    if (!announcement) return;
    const timer = setTimeout(() => setAnnouncement(""), 1000);
    return () => clearTimeout(timer);
  }, [announcement]);

  function show(now: Follow) {
    setFollow(now);
    onFollowChange?.(now);
  }

  function follow() {
    send((owner) => followUser(owner, user.id), {
      worked: (data) => {
        if (data.__typename === "FollowUserResponse") {
          show(FOLLOWING);
          setAnnouncement(t("nowFollowing", { name: displayName }));
        } else {
          show({ ...NOT_FOLLOWING, viewerSentFollowRequest: data.followRequest });
          setAnnouncement(t("requestSent", { name: displayName }));
        }
      },
      readAgain,
    });
  }

  function unfollow() {
    setIsHovered(false);
    send((owner) => unfollowUser(owner, user.id), {
      worked: ({ wasMutualFollow }) => {
        show(NOT_FOLLOWING);
        if (!wasMutualFollow) {
          setAnnouncement(t("unfollowedName", { name: displayName }));
          return;
        }
        const toastId = toast.add({
          title: t("unfollowedUndo", { name: displayName }),
          timeout: 5000,
          actionProps: {
            children: t("undo"),
            onClick: () => {
              toast.close(toastId);
              follow();
            },
          },
        });
      },
      readAgain,
    });
  }

  function cancelRequest(requestId: string) {
    send((owner) => cancelFollowRequest(owner, requestId), {
      worked: () => {
        show(NOT_FOLLOWING);
        setAnnouncement(t("requestCancelled"));
      },
      readAgain,
    });
  }

  function getButtonText(): string {
    if (viewerSentFollowRequest) return t("requested");
    if (!viewerFollowsUser) return t("follow");
    if (isHovered) return t("unfollow");
    return t("following");
  }

  function getButtonVariant(): "default" | "destructive" | "outline" {
    if (viewerSentFollowRequest) return "outline";
    if (!viewerFollowsUser) return "default";
    if (isHovered) return "destructive";
    return "outline";
  }

  function handleClick() {
    if (viewerSentFollowRequest) cancelRequest(viewerSentFollowRequest.id);
    else if (viewerFollowsUser) unfollow();
    else follow();
  }

  function getAriaLabel(): string {
    if (viewerSentFollowRequest) return t("cancelRequest", { name: displayName });
    return `${viewerFollowsUser ? t("unfollow") : t("follow")} ${displayName}`;
  }

  return (
    <>
      <span className="sr-only" aria-live="polite" role="status">
        {announcement}
      </span>

      <Button
        variant={getButtonVariant()}
        onClick={handleClick}
        disabled={isPending}
        focusableWhenDisabled
        aria-label={getAriaLabel()}
        aria-pressed={viewerSentFollowRequest ? undefined : (viewerFollowsUser ?? false)}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        className="min-w-[6rem]"
      >
        {isPending ? <Spinner data-icon="inline-start" /> : null}
        {getButtonText()}
      </Button>
    </>
  );
}
