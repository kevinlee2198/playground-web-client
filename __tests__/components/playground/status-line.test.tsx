import { announceWhile, StatusLine } from "@/components/playground/status-line";
import { act, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { renderWithMessages } from "../../helpers/render-with-messages";

const pass = (ms: number) => act(() => vi.advanceTimersByTime(ms));

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

it("speaks up when sending takes longer than a moment, until the last send has ended", async () => {
  const first = Promise.withResolvers<void>();
  const second = Promise.withResolvers<void>();
  renderWithMessages(<StatusLine />);

  act(() => {
    void announceWhile(first.promise);
    void announceWhile(second.promise);
  });
  pass(299);
  expect(screen.queryByText("Sending…")).not.toBeInTheDocument();
  pass(1);
  expect(screen.getByText("Sending…")).toHaveAttribute("aria-live", "polite");

  await act(async () => first.resolve());
  expect(screen.getByText("Sending…")).toBeInTheDocument();
  await act(async () => second.resolve());
  expect(screen.queryByText("Sending…")).not.toBeInTheDocument();
});
