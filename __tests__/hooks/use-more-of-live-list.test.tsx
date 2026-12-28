import { act, fireEvent, renderHook, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { EndOfList } from "@/components/playground/end-of-list";
import { useMoreOfLiveList } from "@/hooks/use-more-of-live-list";
import { withNextPage } from "@/hooks/use-next-pages";
import type { ReadResult } from "@/lib/graphql/read-for";
import { stubIntersectionObserver } from "../helpers/intersection-observer";
import { renderWithMessages } from "../helpers/render-with-messages";

const readPage = vi.fn<(after: string) => Promise<ReadResult<unknown>>>();
let observer: ReturnType<typeof stubIntersectionObserver>;

function ListEnd({ endCursor }: { endCursor: string }) {
  const more = useMoreOfLiveList({ hasNextPage: true, endCursor }, readPage);
  return <EndOfList {...more} headingId="last-row" />;
}

const retry = () => screen.queryByRole("button", { name: "Try again" });

beforeEach(() => {
  observer = stubIntersectionObserver();
});

afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

it.each([
  { kind: "failed", sentence: "Something went wrong" },
  { kind: "notFound", sentence: "Something went wrong" },
  { kind: "signIn", sentence: "Sign in, then try again." },
] as const)("asks once when the answer is $kind, and for the same page after Try again", async ({ kind, sentence }) => {
  readPage.mockResolvedValue({ kind });
  renderWithMessages(<ListEnd endCursor="a" />);

  await observer.intersect();
  expect(await screen.findByText(sentence)).toBeInTheDocument();
  observer.intersectIfObserved();
  expect(readPage.mock.calls).toEqual([["a"]]);

  await act(async () => fireEvent.click(retry()!));
  expect(readPage.mock.calls).toEqual([["a"], ["a"]]);
});

it("keeps Try again in its place while the page is asked for again", async () => {
  readPage.mockResolvedValueOnce({ kind: "failed" }).mockReturnValueOnce(new Promise(() => {}));
  renderWithMessages(<ListEnd endCursor="a" />);
  await observer.intersect();

  fireEvent.click(await screen.findByRole("button", { name: "Try again" }));

  expect(retry()).toHaveAttribute("aria-busy", "true");
});

it("forgets the request of an end the list no longer has, and asks for the new end", async () => {
  const late = Promise.withResolvers<ReadResult<unknown>>();
  readPage.mockReturnValueOnce(late.promise).mockReturnValueOnce(new Promise(() => {}));
  const { rerender } = renderWithMessages(<ListEnd endCursor="a" />);
  await observer.intersect();

  rerender(<ListEnd endCursor="b" />);
  expect(screen.queryByText("Loading…")).not.toBeInTheDocument();
  await observer.intersect();
  await act(async () => late.resolve({ kind: "failed" }));

  expect(readPage.mock.calls).toEqual([["a"], ["b"]]);
  expect(retry()).not.toBeInTheDocument();
  expect(screen.getByText("Loading…")).toBeInTheDocument();
});

it("asks for more when leaving and entering the view are reported together", () => {
  readPage.mockReturnValue(new Promise(() => {}));
  renderWithMessages(<ListEnd endCursor="a" />);
  const [report] = vi.mocked(IntersectionObserver).mock.calls[0];
  const outThenIn = [{ isIntersecting: false }, { isIntersecting: true }];

  act(() => report(outThenIn as IntersectionObserverEntry[], new IntersectionObserver(report)));

  expect(readPage.mock.calls).toEqual([["a"]]);
});

it("asks for nothing while a request is out, or without a next page", () => {
  readPage.mockReturnValue(new Promise(() => {}));
  const { result, rerender } = renderHook(
    (hasNextPage: boolean) => useMoreOfLiveList({ hasNextPage, endCursor: "a" }, readPage),
    { initialProps: true },
  );

  act(() => result.current.loadNextPage());
  act(() => result.current.loadNextPage());
  rerender(false);
  act(() => result.current.loadNextPage());

  expect(readPage).toHaveBeenCalledTimes(1);
});

it("adds a page only to the list it continues, and nobody twice", () => {
  const list = (ids: string[], endCursor: string) => ({
    edges: ids.map((id) => ({ node: { id } })),
    pageInfo: { hasNextPage: true, endCursor },
  });
  const shown = list(["1", "2"], "a");

  expect(withNextPage(shown, "a", list(["2", "3"], "b"))).toEqual(list(["1", "2", "3"], "b"));
  expect(withNextPage(shown, "z", list(["3"], "b"))).toBe(shown);
});
