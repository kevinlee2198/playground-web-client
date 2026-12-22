import { type MouseEvent, type PointerEvent, useEffect, useRef } from "react";

const LONG_PRESS_MS = 500;

export function useLongPress(onLongPress: (target: Element) => void) {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const wasLong = useRef(false);

  function stop() {
    clearTimeout(timer.current);
  }

  useEffect(() => stop, []);

  return {
    onPointerDown: ({ pointerType, target }: PointerEvent) => {
      stop();
      wasLong.current = false;
      if (pointerType === "mouse" || !(target instanceof Element)) return;
      timer.current = setTimeout(() => {
        wasLong.current = true;
        onLongPress(target);
      }, LONG_PRESS_MS);
    },
    onPointerUp: stop,
    onPointerCancel: stop,
    onClickCapture: (event: MouseEvent) => {
      if (!wasLong.current || event.detail === 0) return;
      wasLong.current = false;
      event.preventDefault();
      event.stopPropagation();
    },
  };
}
