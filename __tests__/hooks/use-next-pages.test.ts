import { act, render, renderHook } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { useNextPages } from "@/hooks/use-next-pages";
import type { ReadResult } from "@/lib/graphql/read-for";
import { stubIntersectionObserver } from "../helpers/intersection-observer";

type Edge = { node: { id: string } };
type Page = Parameters<typeof useNextPages<Edge>>[0];
type Answer = ReadResult<Page>;

const readPage = vi.fn<(after: string) => Promise<Answer>>();

function listOf(...ids: string[]): Page {
  return {
    edges: ids.map((id) => ({ node: { id } })),
    pageInfo: { hasNextPage: true, endCursor: `after-${ids.at(-1)}` },
  };
}

function lastPage(...ids: string[]): Answer {
  const { edges, pageInfo } = listOf(...ids);
  return { kind: "loaded", data: { edges, pageInfo: { ...pageInfo, hasNextPage: false } } };
}

function idsOf(edges: Edge[]) {
  return edges.map(({ node }) => node.id);
}

function renderList(firstPage: Page) {
  return renderHook((page: Page) => useNextPages(page, readPage), { initialProps: firstPage });
}

afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

it("leaves a new list alone when a page arrives for the list before it", async () => {
  const late = Promise.withResolvers<Answer>();
  readPage.mockReturnValueOnce(late.promise);
  const { result, rerender } = renderList(listOf("old-1"));
  act(() => result.current.loadNextPage());
  rerender(listOf("new-1"));

  await act(async () => late.resolve(lastPage("old-2")));

  expect(idsOf(result.current.edges)).toEqual(["new-1"]);
  expect(result.current.hasNextPage).toBe(true);
});

it("loads the next page of a new list while the request of the list before it is still out", async () => {
  const oldAnswer = Promise.withResolvers<Answer>();
  const newAnswer = Promise.withResolvers<Answer>();
  readPage.mockReturnValueOnce(oldAnswer.promise).mockReturnValueOnce(newAnswer.promise);
  const { result, rerender } = renderList(listOf("old-1"));
  act(() => result.current.loadNextPage());
  expect(result.current.isPending).toBe(true);
  rerender(listOf("new-1"));
  expect(result.current.isPending).toBe(false);

  act(() => result.current.loadNextPage());
  expect(readPage).toHaveBeenLastCalledWith("after-new-1");
  await act(async () => oldAnswer.resolve({ kind: "failed" }));
  expect(result.current.isPending).toBe(true);
  expect(result.current.failure).toBeNull();

  await act(async () => newAnswer.resolve(lastPage("new-2")));
  expect(idsOf(result.current.edges)).toEqual(["new-1", "new-2"]);
  expect(result.current.isPending).toBe(false);
});

it("adds the next page once when a list comes back while its first request is still out", async () => {
  const first = Promise.withResolvers<Answer>();
  const second = Promise.withResolvers<Answer>();
  readPage.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
  const listA = listOf("a-1");
  const { result, rerender } = renderList(listA);
  act(() => result.current.loadNextPage());
  rerender(listOf("b-1"));
  rerender(listA);
  act(() => result.current.loadNextPage());

  await act(async () => first.resolve(lastPage("a-2")));
  await act(async () => second.resolve(lastPage("a-2")));

  expect(idsOf(result.current.edges)).toEqual(["a-1", "a-2"]);
});

it("shows an entry once that comes again on a later page, and goes on after that page", async () => {
  readPage
    .mockResolvedValueOnce({ kind: "loaded", data: listOf("a-3", "a-1") })
    .mockResolvedValueOnce({ kind: "loaded", data: listOf("a-2") })
    .mockResolvedValueOnce(lastPage("a-4"));
  const { result } = renderList(listOf("a-1", "a-2"));
  const loadNextPage = () => act(async () => result.current.loadNextPage());

  await loadNextPage();
  expect(idsOf(result.current.edges)).toEqual(["a-1", "a-2", "a-3"]);
  await loadNextPage();
  await loadNextPage();

  expect(idsOf(result.current.edges)).toEqual(["a-1", "a-2", "a-3", "a-4"]);
  expect(readPage.mock.calls).toEqual([["after-a-2"], ["after-a-1"], ["after-a-2"]]);
});

it("leaves a new list alone when the list before it asks for more too late", async () => {
  readPage.mockResolvedValueOnce(lastPage("old-2"));
  const { result, rerender } = renderList(listOf("old-1"));
  const loadOldNextPage = result.current.loadNextPage;
  rerender(listOf("new-1"));

  await act(async () => loadOldNextPage());

  expect(idsOf(result.current.edges)).toEqual(["new-1"]);
});

it("keeps the list when the first page is a new object with the same edges", async () => {
  readPage.mockResolvedValueOnce(lastPage("a-2"));
  const firstPage = listOf("a-1");
  const { result, rerender } = renderList(firstPage);
  await act(async () => result.current.loadNextPage());

  rerender({ ...firstPage });

  expect(idsOf(result.current.edges)).toEqual(["a-1", "a-2"]);
});

it("goes on from the last page it loaded, also after a failure, and stops at the end", async () => {
  readPage
    .mockResolvedValueOnce({ kind: "loaded", data: listOf("a-2") })
    .mockResolvedValueOnce({ kind: "failed" })
    .mockResolvedValueOnce(lastPage("a-3"));
  const { result } = renderList(listOf("a-1"));
  const loadNextPage = () => act(async () => result.current.loadNextPage());

  await loadNextPage();
  await loadNextPage();
  expect(idsOf(result.current.edges)).toEqual(["a-1", "a-2"]);
  await loadNextPage();
  await loadNextPage();

  expect(idsOf(result.current.edges)).toEqual(["a-1", "a-2", "a-3"]);
  expect(result.current.hasNextPage).toBe(false);
  expect(readPage.mock.calls).toEqual([["after-a-1"], ["after-a-2"], ["after-a-2"]]);
});

it.each([
  { kind: "signIn", failure: "signIn" },
  { kind: "failed", failure: "failed" },
  { kind: "notFound", failure: "failed" },
] as const)(
  "says why a page did not load, and forgets it when the page arrives: $kind",
  async ({ kind, failure }) => {
    const retry = Promise.withResolvers<Answer>();
    readPage.mockResolvedValueOnce({ kind }).mockReturnValueOnce(retry.promise);
    const { result } = renderList(listOf("a-1"));

    await act(async () => result.current.loadNextPage());
    expect(result.current.failure).toBe(failure);
    expect(result.current.isPending).toBe(false);

    act(() => result.current.loadNextPage());
    expect(result.current.failure).toBe(failure);
    expect(result.current.isPending).toBe(true);

    await act(async () => retry.resolve(lastPage("a-2")));
    expect(result.current.failure).toBeNull();
    expect(idsOf(result.current.edges)).toEqual(["a-1", "a-2"]);
  },
);

it.each([
  { reports: [false, true], asked: [["after-a-1"]] },
  { reports: [true, false], asked: [] },
])("goes by the newest of the reports that arrive together: $reports", ({ reports, asked }) => {
  stubIntersectionObserver();
  readPage.mockReturnValue(new Promise(() => {}));
  const firstPage = listOf("a-1");
  function ListEnd() {
    const { endOfListRef } = useNextPages(firstPage, readPage);
    return createElement("div", { ref: endOfListRef });
  }
  render(createElement(ListEnd));
  const [report] = vi.mocked(IntersectionObserver).mock.calls[0];
  const entries = reports.map((isIntersecting) => ({ isIntersecting }));

  act(() => report(entries as IntersectionObserverEntry[], {} as IntersectionObserver));

  expect(readPage.mock.calls).toEqual(asked);
});
