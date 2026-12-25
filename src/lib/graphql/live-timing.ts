const RETRY_WAITS_MS = [1_000, 2_000, 4_000, 8_000, 16_000, 30_000];
const RETRY_WAIT_SPREAD = 0.5;
const CATCH_UP_SPREAD_MS = 2_000;

export const CATCH_UP_LIMIT_MS = 10_000;
export const FIRST_EVENT_LIMIT_MS = 10_000;
export const SILENCE_LIMIT_MS = 45_000;
export const MAX_RETRIES = 10;
export const STABLE_AFTER_MS = 60_000;
export const SHOW_RETRYING_AFTER_MS = 3_000;

export function retryWait(retries: number): number {
  const wait = RETRY_WAITS_MS[Math.min(retries, RETRY_WAITS_MS.length - 1)];
  return wait * (1 + RETRY_WAIT_SPREAD * Math.random());
}

export function catchUpWait(): number {
  return CATCH_UP_SPREAD_MS * Math.random();
}
