import { expect, type Page } from "@playwright/test";
import { operationNameOf } from "@/lib/graphql/typed-document";

interface LiveMessage {
  id: string;
  type: string;
  payload?: { operationName?: string };
}

function read(frame: string | Buffer): LiveMessage {
  return JSON.parse(String(frame));
}

export async function openLive(page: Page, path: string, subscription: string) {
  const name = operationNameOf(subscription);
  let starts = 0;

  await page.goto("about:blank");
  page.on("websocket", (socket) => {
    const withoutEvent = new Set<string>();
    socket.on("framesent", (frame) => {
      const { id, type, payload } = read(frame.payload);
      if (type === "subscribe" && payload?.operationName === name) withoutEvent.add(id);
    });
    socket.on("framereceived", (frame) => {
      const { id, type } = read(frame.payload);
      if (type === "next" && withoutEvent.delete(id)) starts += 1;
    });
  });
  await page.goto(path);
  await expect.poll(() => starts, `${name} should be live`).toBeGreaterThan(0);
  return () => starts;
}
