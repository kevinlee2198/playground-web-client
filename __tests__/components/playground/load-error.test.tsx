import { act, fireEvent, screen } from "@testing-library/react";
import { startTransition, useState } from "react";
import { expect, it, vi } from "vitest";
import { LoadError } from "@/components/playground/load-error";
import { renderWithMessages } from "../../helpers/render-with-messages";

function Section({ load }: { load: () => Promise<boolean> }) {
  const [loaded, setLoaded] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  function retry() {
    setIsLoading(true);
    void load().then((result) => {
      setLoaded(result);
      setIsLoading(false);
    });
  }

  return (
    <>
      <h3 id="people">People</h3>
      {loaded ? (
        <p>Everyone</p>
      ) : (
        <LoadError headingId="people" onRetry={retry} isLoading={isLoading} failure="failed" />
      )}
    </>
  );
}

function renderAndRetry() {
  const answer = Promise.withResolvers<boolean>();
  const load = vi.fn(() => answer.promise);
  renderWithMessages(<Section load={load} />);
  const button = screen.getByRole("button", { name: "Try again" });
  button.focus();
  fireEvent.click(button);
  return { answer, button, load };
}

it("announces the failure", () => {
  renderWithMessages(
    <LoadError headingId="people" onRetry={vi.fn()} isLoading={false} failure="failed" />,
  );

  expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong");
});

it("asks the person to sign in when that is what is missing", () => {
  renderWithMessages(
    <LoadError headingId="people" onRetry={vi.fn()} isLoading={false} failure="signIn" />,
  );

  expect(screen.getByRole("alert")).toHaveTextContent("Sign in, then try again.");
});

it("is busy while the retry runs, takes no second press and keeps the focus", async () => {
  const { answer, button, load } = renderAndRetry();

  expect(button).toHaveAttribute("aria-busy", "true");
  expect(button).toHaveAttribute("aria-disabled", "true");
  expect(button).toHaveFocus();
  fireEvent.click(button);
  expect(load).toHaveBeenCalledTimes(1);

  await act(async () => answer.resolve(false));
});

it("announces the failure again when the retry fails, and can be pressed again", async () => {
  const { answer, button } = renderAndRetry();
  const alert = screen.getByRole("alert");
  expect(alert).toBeEmptyDOMElement();

  await act(async () => answer.resolve(false));

  expect(screen.getByRole("alert")).toBe(alert);
  expect(alert).toHaveTextContent("Something went wrong");
  expect(button).toHaveAttribute("aria-busy", "false");
  expect(button).not.toHaveAttribute("aria-disabled", "true");
  expect(button).toHaveFocus();
});

it("moves the focus to the section's heading when the retry succeeds", async () => {
  const { answer } = renderAndRetry();

  await act(async () => answer.resolve(true));

  expect(screen.getByText("Everyone")).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "People" })).toHaveFocus();
});

it("moves the focus only when it goes away, and then to the heading of that moment", () => {
  const sections = (headingId: string, failed: boolean) => (
    <>
      <h3 id="first">First</h3>
      <h3 id="second">Second</h3>
      {failed && (
        <LoadError headingId={headingId} onRetry={vi.fn()} isLoading={false} failure="failed" />
      )}
    </>
  );
  const { rerender } = renderWithMessages(sections("first", true));
  const button = screen.getByRole("button", { name: "Try again" });
  const onBlur = vi.fn();
  button.focus();
  button.addEventListener("blur", onBlur);

  rerender(sections("second", true));
  expect(onBlur).not.toHaveBeenCalled();

  rerender(sections("second", false));
  expect(screen.getByRole("heading", { name: "Second" })).toHaveFocus();
});

it("leaves the focus alone when it is somewhere else", async () => {
  const { answer, button } = renderAndRetry();
  button.blur();

  await act(async () => answer.resolve(true));

  expect(document.body).toHaveFocus();
});

it("can be pressed again as soon as the list says it is done, also while an action elsewhere is running", async () => {
  const elsewhere = Promise.withResolvers<void>();
  await act(async () => startTransition(() => elsewhere.promise));
  const { answer, button } = renderAndRetry();

  expect(button).toHaveAttribute("aria-busy", "true");
  await act(async () => answer.resolve(false));

  expect(button).toHaveAttribute("aria-busy", "false");
  expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong");
  await act(async () => elsewhere.resolve());
});
