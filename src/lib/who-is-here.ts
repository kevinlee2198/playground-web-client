import { forgetRecentSearches } from "@/hooks/use-recent-searches";
import { useSyncExternalStore } from "react";
import { $store, getSession } from "./auth-client";

export interface Here {
  subject: string | null;
  session: { id: string };
}

interface PageLoad {
  page: string | null;
  here: string | null;
  at: number;
  isRepeat: boolean;
}

const NOTE_KEY = "playground.signed-out.";
const LOAD_KEY = "playground.page-load";
const NOTE_KEPT_MS = 30_000;
const LOAD_HELD_BACK_MS = 10_000;
const LEAVING_LIMIT_MS = 30_000;
const ANSWER_LIMIT_MS = 10_000;

let leaving = false;
let unfinishedLogout: string | null = null;
let leavingTimer: ReturnType<typeof setTimeout> | undefined;
let openPagePersons = 0;
const pagePersonListeners = new Set<() => void>();
const leavingListeners = new Set<() => void>();

function withStorage<T>(access: () => T, otherwise: T): T {
  try {
    return access();
  } catch {
    return otherwise;
  }
}

function timeLeft(since: number, limit: number) {
  return Math.max(since + limit - Date.now(), 0);
}

function personOf(here: Here | null) {
  return here && (here.subject ?? "");
}

export function recheck(): void {
  $store.notify("$sessionSignal");
}

export function noteSignOut(subjects: (string | null)[]): void {
  withStorage(() => {
    for (const subject of subjects) {
      if (subject) localStorage.setItem(NOTE_KEY + subject, String(Date.now()));
    }
  }, undefined);
}

function signedOutAt(subject: string | null): number | null {
  if (subject === null) return null;
  return withStorage(() => {
    const note = localStorage.getItem(NOTE_KEY + subject);
    if (note === null) return null;
    const writtenAt = Number(note);
    if (writtenAt <= Date.now()) return writtenAt;
    noteSignOut([subject]);
    return Date.now();
  }, null);
}

function removeNoteIfOld(subject: string, askedAt: number) {
  const writtenAt = signedOutAt(subject);
  if (writtenAt === null || askedAt - writtenAt < NOTE_KEPT_MS) return;
  withStorage(() => localStorage.removeItem(NOTE_KEY + subject), undefined);
}

function noteTimeLeft(subject: string | null) {
  const writtenAt = signedOutAt(subject);
  return writtenAt === null ? null : timeLeft(writtenAt, NOTE_KEPT_MS);
}

export function noteDueIn(page: string | null): number | null {
  return noteTimeLeft(page) || null;
}

function rememberLoad(load: PageLoad) {
  return withStorage(() => {
    sessionStorage.setItem(LOAD_KEY, JSON.stringify(load));
    return true;
  }, false);
}

function forgetLoad() {
  withStorage(() => sessionStorage.removeItem(LOAD_KEY), undefined);
}

function sameLoad(page: string | null, here: Here | null): PageLoad | null {
  return withStorage(() => {
    const load: PageLoad | null = JSON.parse(sessionStorage.getItem(LOAD_KEY) ?? "null");
    if (load?.page !== page || load.here !== personOf(here)) return null;
    if (load.at <= Date.now()) return load;
    const loadedNow = { ...load, at: Date.now() };
    rememberLoad(loadedNow);
    return loadedNow;
  }, null);
}

export async function askWhoIsHere(): Promise<Here | null | undefined> {
  try {
    const signal = AbortSignal.timeout(ANSWER_LIMIT_MS);
    const { data, error } = await getSession({ fetchOptions: { signal } });
    return error ? undefined : data;
  } catch {
    return undefined;
  }
}

function isWrongPage(page: string | null, here: Here | null, hasSignedOut: boolean) {
  if (!here) return page !== null && hasSignedOut;
  if (page === null) return true;
  return here.subject !== null && here.subject !== page;
}

export async function mustLeave(page: string | null, here: Here | null): Promise<boolean> {
  const isNoteOld = noteTimeLeft(page) === 0;
  if (personOf(here) === page && !isNoteOld) {
    forgetLoad();
    return false;
  }

  const askedAt = Date.now();
  const found = await askWhoIsHere();
  if (found === undefined) return false;
  if (found?.subject) {
    removeNoteIfOld(found.subject, askedAt);
    if (page !== null && found.subject !== page) forgetRecentSearches();
  }
  if (isWrongPage(page, found, signedOutAt(page) !== null)) return true;

  forgetLoad();
  if (personOf(found) !== personOf(here)) recheck();
  return false;
}

function announceLeaving() {
  leavingListeners.forEach((listener) => listener());
}

export function setLeaving(isNowLeaving: boolean): void {
  clearTimeout(leavingTimer);
  leaving = isNowLeaving;
  unfinishedLogout = null;
  announceLeaving();
}

export function isLeaving(): boolean {
  return leaving;
}

export function expectLogout(url: string): void {
  clearTimeout(leavingTimer);
  leavingTimer = setTimeout(() => {
    unfinishedLogout = url;
    announceLeaving();
  }, LEAVING_LIMIT_MS);
}

function subscribeToLeaving(listener: () => void) {
  leavingListeners.add(listener);
  return () => leavingListeners.delete(listener);
}

export function useIsLeaving(): boolean {
  return useSyncExternalStore(subscribeToLeaving, isLeaving, () => false);
}

function countPagePersons(change: number) {
  openPagePersons += change;
  pagePersonListeners.forEach((listener) => listener());
}

export function announcePagePerson(): () => void {
  countPagePersons(1);
  return () => countPagePersons(-1);
}

function subscribeToPagePersons(listener: () => void) {
  pagePersonListeners.add(listener);
  return () => pagePersonListeners.delete(listener);
}

export function useHasPagePerson(): boolean {
  return useSyncExternalStore(
    subscribeToPagePersons,
    () => openPagePersons > 0,
    () => false,
  );
}

export function useUnfinishedLogout(): string | null {
  return useSyncExternalStore(
    subscribeToLeaving,
    () => unfinishedLogout,
    () => null,
  );
}

export function leavePage(
  page: string | null,
  here: Here | null,
): number | "cannotLoad" | null {
  if (leaving) return null;
  const load = sameLoad(page, here);
  if (load?.isRepeat) return null;
  const heldBackFor = load && timeLeft(load.at, LOAD_HELD_BACK_MS);
  if (heldBackFor) return heldBackFor;

  const isWrittenDown = rememberLoad({
    page,
    here: personOf(here),
    at: Date.now(),
    isRepeat: load !== null,
  });
  if (!isWrittenDown) return "cannotLoad";

  setLeaving(true);
  leavingTimer = setTimeout(() => {
    setLeaving(false);
    recheck();
  }, LEAVING_LIMIT_MS);
  window.location.reload();
  return null;
}

if (typeof window !== "undefined") {
  window.addEventListener("storage", ({ key, newValue }) => {
    if (key?.startsWith(NOTE_KEY) && newValue !== null) recheck();
  });
  window.addEventListener("pageshow", ({ persisted }) => {
    if (!persisted) return;
    forgetLoad();
    setLeaving(false);
    recheck();
  });
}
