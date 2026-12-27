import { expect, type Page } from "@playwright/test";
import type { GameEventsSubscription } from "@/hooks/game-events.generated";

interface ServerMessage {
  type: string;
  payload?: { data?: Partial<GameEventsSubscription> | null };
}

function startsGameEvents(frame: string | Buffer) {
  const { type, payload }: ServerMessage = JSON.parse(String(frame));
  return (
    type === "next" &&
    payload?.data?.gameEvents?.__typename === "GameSubscriptionStartedEvent"
  );
}

export async function openLiveGame(page: Page, gameId: string) {
  let starts = 0;
  page.on("websocket", (socket) =>
    socket.on("framereceived", ({ payload }) => {
      if (startsGameEvents(payload)) starts += 1;
    }),
  );
  await page.goto(`/en/game/${gameId}`);
  await expect.poll(() => starts, "the game's page should be live").toBeGreaterThan(0);
  return () => starts;
}
