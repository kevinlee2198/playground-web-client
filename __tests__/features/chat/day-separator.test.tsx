import { afterEach, expect, it, vi } from "vitest";
import { DaySeparator } from "@/components/chat/day-separator";
import { renderWithMessages } from "../../helpers/render-with-messages";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

it("names the reader's day of a message, not the day in UTC", () => {
  vi.stubEnv("TZ", "America/New_York");
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-07-10T16:00:00Z") });

  const { container } = renderWithMessages(<DaySeparator timestamp="2026-07-04T02:00:00Z" />);

  expect(container).toHaveTextContent(/^July 3$/);
});
