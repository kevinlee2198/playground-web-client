import { act, fireEvent, screen } from "@testing-library/react";
import { notFound } from "next/navigation";
import { Component, StrictMode, use, useState, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { renderWithMessages } from "../helpers/render-with-messages";

const { addToast } = vi.hoisted(() => ({ addToast: vi.fn() }));

vi.mock("@/components/ui/toast", () => ({ toast: { add: addToast } }));
vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "alice" }));

import { SendStatus } from "@/components/playground/send-status";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { useChange } from "@/hooks/use-change";
import type { Outcome, Owner } from "@/lib/graphql/change";

const REFUSED = "That's no longer possible. This page now shows the latest.";
const SIGN_IN = "Sign in, then try again.";
const FAILED = "Something went wrong. Try again.";
const TOO_MANY = "That's too many in a short time. Try again later.";

type Link = { id: string };
type Refused = { __typename: "RefusedError"; reference: string };
type LinkError =
  | Refused
  | { __typename: "InputError"; reference: string }
  | { __typename: "RateLimitedError"; reference: string };

const addLink = vi.fn<(owner: Owner, url: string) => Promise<Outcome<Link, LinkError>>>();
const endGame = vi.fn<(owner: Owner, id: string) => Promise<Outcome<Link, Refused>>>();
const worked = vi.fn();
const input = vi.fn();
const readAgain = vi.fn();

function AddLink() {
  const [isSaving, send] = useChange();
  return (
    <button
      disabled={isSaving}
      onClick={() =>
        send((owner) => addLink(owner, "https://a.test"), { worked, input, readAgain })
      }
    >
      Add
    </button>
  );
}

function EndGame() {
  const [isEnding, sendEnd] = useChange();
  return (
    <button disabled={isEnding} onClick={() => sendEnd((owner) => endGame(owner, "7"))}>
      End
    </button>
  );
}

class Boundary extends Component<{ children: ReactNode }, { hasFailed: boolean }> {
  state = { hasFailed: false };

  static getDerivedStateFromError() {
    return { hasFailed: true };
  }

  render() {
    return this.state.hasFailed ? "The error page" : this.props.children;
  }
}

const button = () => screen.getByRole("button");

async function press(part: ReactNode) {
  renderWithMessages(<Boundary>{part}</Boundary>);
  await act(async () => fireEvent.click(button()));
}

function refusedWith(typename: string) {
  return { kind: "refused", error: { __typename: typename, reference: "1" } } as Outcome<
    never,
    never
  >;
}

beforeEach(() => {
  addLink.mockResolvedValue({ kind: "worked", data: { id: "1" } });
  endGame.mockResolvedValue({ kind: "worked", data: { id: "7" } });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("useChange", () => {
  it("sends the change for the person the page shows, and hands over what came back", async () => {
    await press(<AddLink />);

    expect(addLink).toHaveBeenCalledExactlyOnceWith("alice", "https://a.test");
    expect(worked).toHaveBeenCalledExactlyOnceWith({ id: "1" });
    expect(input).not.toHaveBeenCalled();
    expect(addToast).not.toHaveBeenCalled();
  });

  it("needs no handlers", async () => {
    await press(<EndGame />);

    expect(endGame).toHaveBeenCalledExactlyOnceWith("alice", "7");
    expect(addToast).not.toHaveBeenCalled();
    expect(button()).toBeEnabled();
  });

  it.each<[string, Outcome<never, never>, string]>([
    ["RefusedError", refusedWith("RefusedError"), REFUSED],
    ["RateLimitedError", refusedWith("RateLimitedError"), TOO_MANY],
    ["an error the app does not know", refusedWith("NewError"), FAILED],
    ["signIn", { kind: "signIn" }, SIGN_IN],
    ["failed", { kind: "failed" }, FAILED],
  ])("says one shared sentence for %s", async (_name, outcome, title) => {
    addLink.mockResolvedValue(outcome);

    await press(<AddLink />);

    expect(addToast).toHaveBeenCalledExactlyOnceWith({ title, type: "error" });
    expect(worked).not.toHaveBeenCalled();
    expect(input).not.toHaveBeenCalled();
  });

  it("leaves the sentence for an InputError to the screen", async () => {
    addLink.mockResolvedValue(refusedWith("InputError"));

    await press(<AddLink />);

    expect(input).toHaveBeenCalledOnce();
    expect(addToast).not.toHaveBeenCalled();
  });

  it("does not stay silent for an InputError the screen has no sentence for", async () => {
    endGame.mockResolvedValue(refusedWith("InputError"));

    await press(<EndGame />);

    expect(addToast).toHaveBeenCalledExactlyOnceWith({ title: FAILED, type: "error" });
  });

  it("reads again after a refusal", async () => {
    addLink.mockResolvedValue(refusedWith("RefusedError"));

    await press(<AddLink />);

    expect(readAgain).toHaveBeenCalledOnce();
    expect(readAgain).toHaveBeenCalledAfter(addToast);
  });

  it("is no longer saving while the data is read again", async () => {
    const reading = Promise.withResolvers<void>();
    onTestFinished(() => act(async () => reading.resolve()));
    readAgain.mockReturnValueOnce(reading.promise);
    addLink.mockResolvedValue(refusedWith("RefusedError"));

    await press(<AddLink />);

    expect(readAgain).toHaveBeenCalledOnce();
    expect(button()).toBeEnabled();
  });

  it("shows what readAgain sets together with the new page, not on the old one", async () => {
    const newPage = Promise.withResolvers<string>();
    const oldPage = Promise.resolve("old page");
    const Page = () => {
      const [page, setPage] = useState(oldPage);
      const [list, setList] = useState("long list");
      const [, sendEnd] = useChange();
      const end = async () => {
        setPage(newPage.promise);
        return refusedWith("RefusedError");
      };
      return (
        <button onClick={() => sendEnd(end, { readAgain: () => setList("first entries") })}>
          {use(page)}, {list}
        </button>
      );
    };
    await act(async () => renderWithMessages(<Page />));

    await act(async () => fireEvent.click(button()));
    expect(addToast).toHaveBeenCalledOnce();
    expect(button()).toHaveTextContent("old page, long list");

    await act(async () => newPage.resolve("new page"));
    expect(button()).toHaveTextContent("new page, first entries");
  });

  it.each<[string, Outcome<Link, never>]>([
    ["worked", { kind: "worked", data: { id: "1" } }],
    ["InputError", refusedWith("InputError")],
    ["RateLimitedError", refusedWith("RateLimitedError")],
    ["an error the app does not know", refusedWith("NewError")],
    ["signIn", { kind: "signIn" }],
    ["differentPerson", { kind: "differentPerson" }],
    ["failed", { kind: "failed" }],
  ])("does not read again after any other outcome: %s", async (_name, outcome) => {
    addLink.mockResolvedValue(outcome);

    await press(<AddLink />);

    expect(addLink).toHaveBeenCalledOnce();
    expect(readAgain).not.toHaveBeenCalled();
  });

  it("says nothing when a different person is signed in", async () => {
    addLink.mockResolvedValue({ kind: "differentPerson" });

    await press(<AddLink />);

    expect(addToast).not.toHaveBeenCalled();
    expect(worked).not.toHaveBeenCalled();
  });

  it("keeps the page when the connection is lost", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    addLink.mockRejectedValue(new TypeError("Failed to fetch"));

    await press(<AddLink />);

    expect(screen.queryByText("The error page")).not.toBeInTheDocument();
    expect(button()).toBeEnabled();
    expect(addToast).toHaveBeenCalledExactlyOnceWith({ title: FAILED, type: "error" });
  });

  it("leaves an error that belongs to Next to Next", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    addLink.mockImplementation(async () => notFound());

    await press(<AddLink />);

    expect(screen.getByText("The error page")).toBeInTheDocument();
    expect(addToast).not.toHaveBeenCalled();
  });

  it("does not report a fault in a handler as a failed change", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    worked.mockImplementationOnce(() => {
      throw new Error("a bug");
    });

    await press(<AddLink />);

    expect(screen.getByText("The error page")).toBeInTheDocument();
    expect(addToast).not.toHaveBeenCalled();
  });

  it("is saving until the answer is here, so that pressing twice sends once", async () => {
    const answer = Promise.withResolvers<Outcome<Link, LinkError>>();
    addLink.mockReturnValue(answer.promise);

    await press(
      <StrictMode>
        <AddLink />
      </StrictMode>,
    );
    expect(button()).toBeDisabled();
    fireEvent.click(button());
    expect(addLink).toHaveBeenCalledOnce();

    await act(async () => answer.resolve({ kind: "failed" }));
    expect(button()).toBeEnabled();
  });

  it("tells a screen reader that a change is being sent, also from an open dialog", async () => {
    const answer = Promise.withResolvers<Outcome<Link, Refused>>();
    endGame.mockReturnValue(answer.promise);
    renderWithMessages(
      <>
        <SendStatus />
        <Dialog open>
          <DialogContent showCloseButton={false}>
            <EndGame />
          </DialogContent>
        </Dialog>
      </>,
    );
    expect(screen.queryByText("Sending…")).not.toBeInTheDocument();

    await act(async () => fireEvent.click(button()));
    const said = screen.getByText("Sending…");
    expect(said).toHaveAttribute("aria-live", "polite");
    expect(said.closest("[aria-hidden=true]")).toBeNull();

    await act(async () => answer.resolve({ kind: "failed" }));
    expect(said).toBeEmptyDOMElement();
  });

  it("sends once while saving, although the control is not disabled", async () => {
    const answer = Promise.withResolvers<Outcome<Link, Refused>>();
    endGame.mockReturnValue(answer.promise);
    const AlwaysEnabled = () => {
      const [, sendEnd] = useChange();
      return <button onClick={() => sendEnd((owner) => endGame(owner, "7"))}>End</button>;
    };

    await press(<AlwaysEnabled />);
    fireEvent.click(button());
    fireEvent.click(button());
    await act(async () => answer.resolve({ kind: "failed" }));

    expect(endGame).toHaveBeenCalledOnce();
    expect(addToast).toHaveBeenCalledOnce();

    await act(async () => fireEvent.click(button()));
    expect(endGame).toHaveBeenCalledTimes(2);
  });

  it("asks for exactly the handlers the union needs", () => {
    const Use = () => {
      const [, send] = useChange();
      send((owner) => endGame(owner, "7"));
      send((owner) => endGame(owner, "7"), { worked: ({ id }) => id satisfies string });
      send((owner) => addLink(owner, ""), { input });
      send((owner) => addLink(owner, ""), { input, worked: ({ id }) => id satisfies string });
      // @ts-expect-error an InputError needs a sentence of the screen
      send((owner) => addLink(owner, ""));
      // @ts-expect-error an InputError needs a sentence of the screen
      send((owner) => addLink(owner, ""), { worked });
      send((owner) => endGame(owner, "7"), { readAgain });
      send((owner) => addLink(owner, ""), { input, readAgain });
      // @ts-expect-error the union has no InputError
      send((owner) => endGame(owner, "7"), { input });
    };
    expect(Use).toBeTypeOf("function");
  });
});
