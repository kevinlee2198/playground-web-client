"use client";

import { useRouter } from "@/i18n/navigation";
import { focusPageTitleIfLost } from "@/lib/focus-heading";
import { useEffect } from "react";

let isMoving = false;

export function expectArrival() {
  isMoving = true;
}

export function isArrivalExpected(): boolean {
  return isMoving;
}

export function useMoveOn() {
  const router = useRouter();

  return (href: string) => {
    expectArrival();
    router.replace(href);
  };
}

export function FocusOnArrival() {
  useEffect(() => {
    if (!isMoving) return;
    isMoving = false;
    focusPageTitleIfLost();
  }, []);

  return null;
}
