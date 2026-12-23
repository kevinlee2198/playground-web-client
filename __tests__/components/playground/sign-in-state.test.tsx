import { fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderWithMessages } from "../../helpers/render-with-messages";

const { signInWithKeycloak } = vi.hoisted(() => ({ signInWithKeycloak: vi.fn() }));

vi.mock("@/lib/auth-client", () => ({ signInWithKeycloak }));

import { SignInState } from "@/components/playground/sign-in-state";

const heading = () => screen.getByRole("heading", { level: 1, name: "Sign in to see this." });

it("is a region named by the page's only title, inside the layout's main", () => {
  renderWithMessages(<SignInState />);

  expect(screen.getAllByRole("heading")).toEqual([heading()]);
  expect(screen.getByRole("region", { name: "Sign in to see this." })).toContainElement(heading());
  expect(screen.queryByRole("main")).not.toBeInTheDocument();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

it("signs in with its button", () => {
  renderWithMessages(<SignInState />);

  const region = screen.getByRole("region", { name: "Sign in to see this." });
  fireEvent.click(within(region).getByRole("button", { name: "Sign In" }));

  expect(signInWithKeycloak).toHaveBeenCalledOnce();
});

describe("the focus", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const Page = ({ isOpen }: { isOpen: boolean }) => (
    <>
      <button>Stays</button>
      {isOpen ? <SignInState /> : <a href="#next">Next</a>}
    </>
  );

  function appearAfterFocusOn(element: () => HTMLElement) {
    const { rerender } = renderWithMessages(<Page isOpen={false} />);
    element().focus();
    rerender(<Page isOpen />);
  }

  it("moves to the title when the focused element is no longer displayed", () => {
    vi.spyOn(Element.prototype, "checkVisibility").mockReturnValue(false);
    appearAfterFocusOn(() => screen.getByRole("button", { name: "Stays" }));
    expect(heading()).toHaveFocus();
  });

  it("moves to the title when the focused element has gone", () => {
    appearAfterFocusOn(() => screen.getByRole("link", { name: "Next" }));
    expect(heading()).toHaveFocus();
  });

  it("stays on an element that is still displayed", () => {
    appearAfterFocusOn(() => screen.getByRole("button", { name: "Stays" }));
    expect(screen.getByRole("button", { name: "Stays" })).toHaveFocus();
  });

  it("stays at the top of the document when nothing had it, as after a full page load", () => {
    renderWithMessages(<SignInState />);
    expect(document.body).toHaveFocus();
  });
});
