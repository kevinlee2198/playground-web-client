import { useEffect, useState } from "react";

export const NOTICED_AFTER_MS = 300;

export function useLastsLonger(isGoingOn: boolean, ms: number): boolean {
  const [isLong, setIsLong] = useState(false);

  useEffect(() => {
    if (!isGoingOn) return;
    const timer = setTimeout(() => setIsLong(true), ms);
    return () => {
      clearTimeout(timer);
      setIsLong(false);
    };
  }, [isGoingOn, ms]);

  return isGoingOn && isLong;
}
