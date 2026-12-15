"use client";

import { DiscardChangesDialog } from "@/components/game/discard-changes-dialog";
import { useRouter } from "@/i18n/navigation";
import { registerNavigationGuard } from "@/lib/navigation-guard";
import { useLocale } from "next-intl";
import { useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from "react";

type PendingLeave = { kind: "link"; path: string } | { kind: "navigate"; go: () => void };

interface UnsavedChangesGuardOptions {
  dirty: boolean;
  formRef: RefObject<HTMLFormElement | null>;
}

export interface UnsavedChangesGuard {
  dialog: ReactNode;
  release: () => Promise<void>;
  confirmNavigation: (go: () => void) => void;
}

function linkPath(event: MouseEvent, locale: string): string | null {
  if (event.defaultPrevented || event.button !== 0) return null;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return null;
  const anchor = event.target instanceof Element ? event.target.closest("a[href]") : null;
  if (!(anchor instanceof HTMLAnchorElement)) return null;
  if ((anchor.target !== "" && anchor.target !== "_self") || anchor.hasAttribute("download")) return null;
  const url = new URL(anchor.href);
  const here = window.location;
  if (url.origin !== here.origin) return null;
  if (url.pathname === here.pathname && url.search === here.search) return null;
  const prefix = `/${locale}`;
  if (url.pathname !== prefix && !url.pathname.startsWith(`${prefix}/`)) return null;
  return `${url.pathname.slice(prefix.length) || "/"}${url.search}${url.hash}`;
}

export function useUnsavedChangesGuard({ dirty, formRef }: UnsavedChangesGuardOptions): UnsavedChangesGuard {
  const router = useRouter();
  const locale = useLocale();
  const [released, setReleased] = useState(false);
  const [pending, setPending] = useState<PendingLeave | null>(null);
  const pendingRef = useRef<PendingLeave | null>(null);
  const releasedRef = useRef(false);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const leavingRef = useRef(false);
  const armed = dirty && !released;

  const showDialog = useCallback((leave: PendingLeave | null) => {
    pendingRef.current = leave;
    setPending(leave);
  }, []);

  const ask = useCallback(
    (leave: PendingLeave) => {
      const active = document.activeElement;
      returnFocusRef.current = active instanceof HTMLElement && active !== document.body ? active : null;
      leavingRef.current = false;
      showDialog(leave);
    },
    [showDialog],
  );

  const disarm = useCallback(() => {
    releasedRef.current = true;
    setReleased(true);
  }, []);

  const release = useCallback((): Promise<void> => {
    disarm();
    return Promise.resolve();
  }, [disarm]);

  const confirmNavigation = useCallback(
    (go: () => void) => {
      if (armed) ask({ kind: "navigate", go });
      else go();
    },
    [armed, ask],
  );

  useEffect(() => {
    if (!armed) return;
    function onClick(event: MouseEvent) {
      const path = linkPath(event, locale);
      if (path === null) return;
      event.preventDefault();
      ask({ kind: "link", path });
    }
    function onBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
    }
    document.addEventListener("click", onClick, true);
    window.addEventListener("beforeunload", onBeforeUnload);
    const unregister = registerNavigationGuard((go) => ask({ kind: "navigate", go }));
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("beforeunload", onBeforeUnload);
      unregister();
    };
  }, [armed, ask, locale]);

  function keepEditing() {
    showDialog(null);
  }

  async function discard() {
    const leave = pendingRef.current;
    if (leave === null) return;
    leavingRef.current = true;
    showDialog(null);
    await release();
    if (leave.kind === "link") router.push(leave.path);
    else leave.go();
  }

  function finalFocus(): HTMLElement | boolean {
    if (leavingRef.current) return false;
    const target = returnFocusRef.current;
    if (target?.isConnected) return target;
    return formRef.current?.closest("main")?.querySelector<HTMLElement>("h1") ?? true;
  }

  return {
    dialog: (
      <DiscardChangesDialog open={pending !== null} onKeepEditing={keepEditing} onDiscard={discard} finalFocus={finalFocus} />
    ),
    release,
    confirmNavigation,
  };
}
