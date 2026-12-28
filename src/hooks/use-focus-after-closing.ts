import { useEffect, useRef, type RefObject } from "react";

export function useFocusAfterClosing(isOpen: boolean): RefObject<HTMLButtonElement | null> {
  const openerRef = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);

  useEffect(() => {
    const hasClosed = wasOpen.current && !isOpen;
    wasOpen.current = isOpen;
    if (hasClosed && document.activeElement === document.body) openerRef.current?.focus();
  }, [isOpen]);

  return openerRef;
}
