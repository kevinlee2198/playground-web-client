import type { ReadResult } from "@/lib/graphql/read-for";
import { useEffect, useEffectEvent, useState } from "react";

export function useFirstPage<TPage>(
  read: (signal: AbortSignal) => Promise<ReadResult<TPage>>,
  readAgainWhen: string | number,
) {
  const [firstPage, setFirstPage] = useState<TPage | null>(null);
  const [failure, setFailure] = useState<"signIn" | "failed" | null>(null);
  const [isReadingAgain, setIsReadingAgain] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const readPage = useEffectEvent(read);

  useEffect(() => {
    const reading = new AbortController();
    void readPage(reading.signal).then((result) => {
      if (reading.signal.aborted) return;
      setIsReadingAgain(false);
      if (result.kind === "loaded") {
        setFirstPage(result.data);
        setFailure(null);
      } else {
        setFailure(result.kind === "signIn" ? "signIn" : "failed");
      }
    });
    return () => reading.abort();
  }, [attempt, readAgainWhen]);

  function readAgain() {
    setIsReadingAgain(true);
    setAttempt((count) => count + 1);
  }

  return { firstPage, failure, isReadingAgain, readAgain };
}
