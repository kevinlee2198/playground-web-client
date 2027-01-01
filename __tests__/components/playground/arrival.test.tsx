import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";

vi.mock("@/i18n/navigation", () => ({ useRouter: () => ({ replace: vi.fn() }) }));

import { FocusOnArrival, useMoveOn } from "@/components/playground/arrival";

function LeavingPage() {
  const moveOn = useMoveOn();
  return <button onClick={() => moveOn("/games")}>Leave</button>;
}

function Tab({ page }: { page: "leaving" | "other" | "arrived" }) {
  return (
    <>
      <a href="/games">Games</a>
      <main id="main-content">
        {page === "leaving" ? <LeavingPage /> : null}
        {page === "arrived" ? (
          <>
            <FocusOnArrival />
            <h1>My games</h1>
          </>
        ) : null}
      </main>
    </>
  );
}

function leave() {
  const { rerender } = render(<Tab page="leaving" />);
  const button = screen.getByRole("button", { name: "Leave" });
  button.focus();
  fireEvent.click(button);
  return rerender;
}

it("puts the focus on the heading of the page somebody is moved to", () => {
  const rerender = leave();
  rerender(<Tab page="arrived" />);

  expect(screen.getByRole("heading", { name: "My games" })).toHaveFocus();
});

it("leaves the focus where it is when the person went somewhere else in between", () => {
  const rerender = leave();
  rerender(<Tab page="other" />);
  const link = screen.getByRole("link", { name: "Games" });
  link.focus();
  rerender(<Tab page="arrived" />);

  expect(link).toHaveFocus();
});
