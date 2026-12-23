import { NotLive } from "@/components/playground/not-live";
import type { LiveState } from "@/lib/graphql/subscribe-live";
import { act, fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { renderWithMessages } from "../../helpers/render-with-messages";

const { signInWithKeycloak } = vi.hoisted(() => ({ signInWithKeycloak: vi.fn() }));
vi.mock("@/lib/auth-client", () => ({ signInWithKeycloak }));

const RETRYING: LiveState = { status: "retrying" };
const LIVE: LiveState = { status: "live" };

function show(state: LiveState, isSignedIn = true) {
  const { rerender } = renderWithMessages(<NotLive state={state} isSignedIn={isSignedIn} />);
  return (next: LiveState) => rerender(<NotLive state={next} isSignedIn={isSignedIn} />);
}

const pass = (ms: number) => act(() => vi.advanceTimersByTime(ms));
const status = () => screen.getByRole("status");
const buttons = () => screen.queryAllByRole("button").map((button) => button.textContent);

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  signInWithKeycloak.mockClear();
});

it.each<LiveState>([{ status: "connecting" }, LIVE])("says nothing while $status", (state) => {
  show(state);

  pass(60_000);

  expect(status()).toBeEmptyDOMElement();
  expect(buttons()).toEqual([]);
});

it("says so politely after three seconds of retrying, until the page is live again", () => {
  const update = show(RETRYING);
  const region = status();
  pass(2_999);
  expect(region).toBeEmptyDOMElement();

  pass(1);
  expect(region).toHaveTextContent(/^Not live. Reconnecting…$/);
  expect(screen.queryByRole("alert")).toBeNull();
  expect(buttons()).toEqual([]);

  update(LIVE);
  expect(region).toBeEmptyDOMElement();
});

it("counts the three seconds anew each time", () => {
  const update = show(RETRYING);
  pass(2_000);
  update(LIVE);
  update(RETRYING);

  pass(2_000);

  expect(status()).toBeEmptyDOMElement();
});

it("offers to sign in when that is what live updates need", () => {
  show({ status: "stopped", reason: "signIn" });

  expect(status()).toHaveTextContent("Sign in to see live updates");
  expect(buttons()).toEqual(["Sign In"]);
  fireEvent.click(screen.getByRole("button", { name: "Sign In" }));
  expect(signInWithKeycloak).toHaveBeenCalledTimes(1);
});

it("offers to load the page again when live updates have stopped", () => {
  const reload = vi.fn();
  vi.stubGlobal("location", { reload });
  show({ status: "stopped", reason: "other" });

  expect(status()).toHaveTextContent("Live updates have stopped");
  expect(buttons()).toEqual(["Reload"]);
  fireEvent.click(screen.getByRole("button", { name: "Reload" }));
  expect(reload).toHaveBeenCalledTimes(1);
});

it("offers a signed-out viewer to sign in as well", () => {
  show({ status: "stopped", reason: "other" }, false);

  expect(buttons()).toEqual(["Reload", "Sign In"]);
});
