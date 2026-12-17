import { useCallback, useEffect, useRef, useState } from "react";

export function useAnnouncement(): [string, (message: string) => void] {
  const [announcement, setAnnouncement] = useState("");
  const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(timerRef.current), []);

  const announce = useCallback((message: string) => {
    clearTimeout(timerRef.current);
    setAnnouncement(message);
    timerRef.current = setTimeout(() => setAnnouncement(""), 1000);
  }, []);

  return [announcement, announce];
}
