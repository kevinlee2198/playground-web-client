"use client";

import { DiscardChangesDialog } from "@/components/game/discard-changes-dialog";
import { useRouter } from "@/i18n/navigation";
import { registerNavigationGuard } from "@/lib/navigation-guard";
import { isLeaving } from "@/lib/who-is-here";
import { useLocale } from "next-intl";
import { useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from "react";

const GUARD_BROWSER_BACK = true;
const RELEASE_TIMEOUT_MS = 1000;
const DISCARD_WALK_LIMIT = 10;
const DOC_TOKEN = `${Date.now()}-${Math.random()}`;

type PendingLeave =
  | { kind: "back" }
  | { kind: "link"; path: string }
  | { kind: "navigate"; go: () => void };

interface UnsavedChangesGuardOptions {
  dirty: boolean;
  formRef: RefObject<HTMLFormElement | null>;
}

export interface UnsavedChangesGuard {
  dialog: ReactNode;
  release: () => Promise<void>;
  confirmNavigation: (go: () => void) => void;
  onUserInput: () => void;
}

function guardToken(state: unknown): unknown {
  return typeof state === "object" && state !== null ? (state as { __pgGuard?: unknown }).__pgGuard : undefined;
}

function pathOf(href: string): string {
  const url = new URL(href);
  return `${url.pathname}${url.search}`;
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
  const releasingRef = useRef<Promise<void> | null>(null);
  const onGuardEntryRef = useRef(false);
  const guardHrefRef = useRef<string | null>(null);
  const discardWalkRef = useRef(0);
  const discardPathRef = useRef("");
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const leavingRef = useRef(false);
  const armed = dirty && !released;

  const showDialog = useCallback((leave: PendingLeave | null) => {
    pendingRef.current = leave;
    setPending(leave);
  }, []);

  const ask = useCallback(
    (leave: PendingLeave) => {
      if (pendingRef.current === null) {
        const active = document.activeElement;
        returnFocusRef.current = active instanceof HTMLElement && active !== document.body ? active : null;
      }
      leavingRef.current = false;
      showDialog(leave);
    },
    [showDialog],
  );

  const disarm = useCallback(() => {
    releasedRef.current = true;
    setReleased(true);
  }, []);

  const pushGuardEntry = useCallback(() => {
    if (!GUARD_BROWSER_BACK || releasedRef.current || guardToken(window.history.state) === DOC_TOKEN) return;
    const state = { ...window.history.state, __NA: true, __pgGuard: DOC_TOKEN };
    if (onGuardEntryRef.current) {
      window.history.replaceState(state, "", window.location.href);
    } else {
      window.history.scrollRestoration = "manual";
      window.history.pushState(state, "", window.location.href);
      window.history.scrollRestoration = "auto";
    }
    onGuardEntryRef.current = true;
    guardHrefRef.current = window.location.href;
  }, []);

  const release = useCallback((): Promise<void> => {
    if (releasingRef.current) return releasingRef.current;
    disarm();
    const popped = onGuardEntryRef.current
      ? new Promise<void>((resolve) => {
          const done = () => {
            window.history.scrollRestoration = "auto";
            window.removeEventListener("popstate", done);
            window.clearTimeout(timer);
            resolve();
          };
          const timer = window.setTimeout(done, RELEASE_TIMEOUT_MS);
          window.addEventListener("popstate", done);
          window.history.back();
        })
      : Promise.resolve();
    releasingRef.current = popped;
    return popped;
  }, [disarm]);

  const confirmNavigation = useCallback(
    (go: () => void) => {
      if (armed) ask({ kind: "navigate", go });
      else go();
    },
    [armed, ask],
  );

  useEffect(() => {
    window.history.scrollRestoration = "auto";
    if (guardToken(window.history.state) !== DOC_TOKEN) return;
    onGuardEntryRef.current = true;
    guardHrefRef.current = window.location.href;
  }, []);

  useEffect(() => {
    if (!GUARD_BROWSER_BACK) return;
    function returnToGuardEntry() {
      onGuardEntryRef.current = true;
      if (pendingRef.current?.kind === "back") showDialog(null);
    }
    function onPopState(event: PopStateEvent) {
      const here = window.location.href;
      if (discardWalkRef.current > 0) {
        if (pathOf(here) === discardPathRef.current && discardWalkRef.current < DISCARD_WALK_LIMIT) {
          discardWalkRef.current += 1;
          window.history.back();
        } else {
          discardWalkRef.current = 0;
        }
        return;
      }
      if (releasedRef.current) return;
      if (guardToken(event.state) === DOC_TOKEN) {
        guardHrefRef.current = here;
        returnToGuardEntry();
        return;
      }
      if (here !== guardHrefRef.current) {
        onGuardEntryRef.current = false;
        return;
      }
      if (!onGuardEntryRef.current) {
        returnToGuardEntry();
        return;
      }
      onGuardEntryRef.current = false;
      if (armed) {
        ask({ kind: "back" });
      } else {
        window.history.scrollRestoration = "auto";
        window.history.back();
      }
    }
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [armed, ask, showDialog]);

  useEffect(() => {
    if (!armed) return;
    function onClick(event: MouseEvent) {
      const path = linkPath(event, locale);
      if (path === null) return;
      event.preventDefault();
      ask({ kind: "link", path });
    }
    function onBeforeUnload(event: BeforeUnloadEvent) {
      if (releasedRef.current || isLeaving()) return;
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
    pushGuardEntry();
    showDialog(null);
  }

  async function discard() {
    const leave = pendingRef.current;
    if (leave === null) return;
    leavingRef.current = true;
    showDialog(null);
    if (leave.kind === "back") {
      disarm();
      discardPathRef.current = pathOf(window.location.href);
      discardWalkRef.current = 1;
      window.history.scrollRestoration = "auto";
      window.history.back();
      return;
    }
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
    onUserInput: pushGuardEntry,
  };
}
