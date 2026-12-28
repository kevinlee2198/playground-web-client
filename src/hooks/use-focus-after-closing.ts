import { focusHeading } from "@/lib/focus-heading";
import { isFocusLost } from "@/lib/focused-control";
import { useEffect, useRef, type RefObject } from "react";

export function useFocusAfterClosing<T extends HTMLElement = HTMLButtonElement>(
  isOpen: boolean,
  idWithoutOpener?: string,
): RefObject<T | null> {
  const openerRef = useRef<T>(null);
  const wasOpen = useRef(false);

  useEffect(() => {
    const hasClosed = wasOpen.current && !isOpen;
    wasOpen.current = isOpen;
    if (!hasClosed || !isFocusLost()) return;
    if (openerRef.current) openerRef.current.focus();
    else if (idWithoutOpener) focusHeading(idWithoutOpener);
  }, [isOpen, idWithoutOpener]);

  return openerRef;
}
