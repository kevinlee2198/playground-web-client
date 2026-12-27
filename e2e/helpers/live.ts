import { expect, type Page } from "@playwright/test";
import { operationNameOf } from "@/lib/graphql/typed-document";

interface LiveMessage {
  id: string;
  type: string;
  payload?: {
    operationName?: string;
    data?: Record<string, { __typename?: string } | null> | null;
  };
}

function read(frame: string | Buffer): LiveMessage {
  return JSON.parse(String(frame));
}

export async function openLive(page: Page, path: string, subscription: string) {
  const name = operationNameOf(subscription);
  let starts = 0;
  const kinds = new Set<string | undefined>();

  await page.goto("about:blank");
  page.on("websocket", (socket) => {
    const withoutEvent = new Set<string>();
    const started = new Set<string>();
    socket.on("framesent", (frame) => {
      const { id, type, payload } = read(frame.payload);
      if (type === "subscribe" && payload?.operationName === name) withoutEvent.add(id);
    });
    socket.on("framereceived", (frame) => {
      const { id, type, payload } = read(frame.payload);
      if (type !== "next") return;
      if (withoutEvent.delete(id)) {
        started.add(id);
        starts += 1;
      }
      if (started.has(id)) kinds.add(Object.values(payload?.data ?? {})[0]?.__typename);
    });
  });
  await page.goto(path);
  await expect.poll(() => starts, `${name} should be live`).toBeGreaterThan(0);
  return { starts: () => starts, received: () => [...kinds] };
}
