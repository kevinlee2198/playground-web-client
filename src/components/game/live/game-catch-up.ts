import type { GameCatchUp } from "@/app/api/games/[id]/live/route";
import { CATCH_UP_LIMIT_MS, catchUpWait, retryWait } from "@/lib/graphql/live-timing";

export type CatchUpState = "current" | "failing" | "gone" | "signedOut";

export interface CatchUps {
  request: () => void;
  requestAfterStart: () => void;
  stop: () => void;
}

interface CatchUpHandlers {
  onReadStart: () => (catchUp: GameCatchUp) => boolean;
  onState: (state: CatchUpState) => void;
}

function hasAllStats({ stats }: GameCatchUp): boolean {
  return Object.values(stats).every((rows) => rows !== null);
}

export function createCatchUps(
  gameId: string,
  { onReadStart, onState }: CatchUpHandlers,
): CatchUps {
  let waiting: ReturnType<typeof setTimeout> | undefined;
  let waitEndsAt = Infinity;
  let underway: AbortController | null = null;
  let hasRead = false;
  let hasStopped = false;
  let isRequestedAgain = false;
  let failures = 0;

  function abortRead() {
    underway?.abort();
    underway = null;
  }

  function stop() {
    hasStopped = true;
    clearTimeout(waiting);
    abortRead();
  }

  async function fetchCatchUp(signal: AbortSignal): Promise<GameCatchUp | "gone" | "signedOut"> {
    const response = await fetch(`/api/games/${encodeURIComponent(gameId)}/live`, { signal });
    if (response.status === 404) return "gone";
    if (response.status === 401) return "signedOut";
    if (!response.ok) throw new Error(`The answer has status ${response.status}`);
    return response.json();
  }

  function readWithin(wait: number) {
    const endsAt = performance.now() + wait;
    if (endsAt >= waitEndsAt) return;
    clearTimeout(waiting);
    waitEndsAt = endsAt;
    waiting = setTimeout(read, wait);
  }

  function readSoon() {
    if (hasRead) readWithin(catchUpWait());
    else void read();
  }

  function fail() {
    onState("failing");
    readWithin(retryWait(failures));
    failures += 1;
  }

  async function read() {
    waiting = undefined;
    waitEndsAt = Infinity;
    hasRead = true;
    isRequestedAgain = false;
    const applyCatchUp = onReadStart();
    const reading = new AbortController();
    underway = reading;
    const limit = setTimeout(
      () => reading.abort(new Error("The answer took too long")),
      CATCH_UP_LIMIT_MS,
    );

    try {
      const catchUp = await fetchCatchUp(reading.signal);
      if (underway !== reading) return;
      if (typeof catchUp === "string") {
        stop();
        return onState(catchUp);
      }
      const isApplied = applyCatchUp(catchUp);
      underway = null;
      if (isApplied && !hasAllStats(catchUp)) return fail();
      if (!isApplied || isRequestedAgain) return readSoon();
      failures = 0;
      onState("current");
    } catch (error) {
      if (underway !== reading) return;
      underway = null;
      console.error("Failed to catch up with the game:", error);
      fail();
    } finally {
      clearTimeout(limit);
    }
  }

  return {
    request() {
      if (underway) isRequestedAgain = true;
      else if (!hasStopped && !waiting) readSoon();
    },
    requestAfterStart() {
      if (hasStopped) return;
      abortRead();
      readSoon();
    },
    stop,
  };
}
