import { act, renderHook } from "@testing-library/react";
import { useLayoutEffect } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { found, foundPeople, type SearchAnswer } from "../helpers/found-users";

const { readSearchUsers } = vi.hoisted(() => ({
  readSearchUsers: vi.fn<(variables: unknown, signal: AbortSignal) => Promise<SearchAnswer>>(),
}));

vi.mock("@/app/api/read/search-users/read-search-users", () => ({ readSearchUsers }));

import { useSearchResults } from "@/hooks/use-search-results";

const ali = found("alice", "Alice");
const bob = found("bob", "Bob");
const failed: SearchAnswer = { kind: "failed" };

function renderSearch(limit = 5) {
  const shown: ReturnType<typeof useSearchResults>[] = [];
  const { result, rerender } = renderHook(
    ({ inputValue }) => {
      const search = useSearchResults(inputValue, limit);
      useLayoutEffect(() => {
        shown.push(search);
      });
      return search;
    },
    { initialProps: { inputValue: "" } },
  );

  async function type(inputValue: string) {
    rerender({ inputValue });
    await act(() => vi.advanceTimersByTimeAsync(300));
  }

  return { result, shown, type };
}

function holdBackAnswer() {
  const { promise, resolve } = Promise.withResolvers<SearchAnswer>();
  readSearchUsers.mockReturnValueOnce(promise);
  return (answer: SearchAnswer) => act(async () => resolve(answer));
}

function failOnceGivenUp() {
  readSearchUsers.mockImplementation(
    (_variables, signal) =>
      new Promise((resolve) => signal.addEventListener("abort", () => resolve(failed))),
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

it("is pending from the first moment of a search until its answer", async () => {
  const answerAli = holdBackAnswer();
  const { result, shown, type } = renderSearch();

  await type("ali");

  const duringSearch = shown.filter(({ debouncedValue }) => debouncedValue === "ali");
  expect(duringSearch.map(({ isPending }) => isPending)).not.toContain(false);
  expect(result.current).toMatchObject({ isPending: true, results: [], hasError: false });

  await answerAli(ali);
  expect(result.current).toMatchObject({ isPending: false, results: ali.data.edges, hasError: false });
});

it("ignores an older answer that arrives after a newer one", async () => {
  const answerAli = holdBackAnswer();
  const answerBob = holdBackAnswer();
  const { result, type } = renderSearch();
  await type("ali");
  await type("bob");

  await answerBob(bob);
  await answerAli(ali);

  expect(result.current).toMatchObject({ isPending: false, results: bob.data.edges });
});

it("never shows the people of the search before under a new text", async () => {
  readSearchUsers.mockResolvedValueOnce(ali);
  const { shown, type } = renderSearch();
  await type("ali");
  holdBackAnswer();

  await type("bob");

  const underBob = shown.filter(({ debouncedValue }) => debouncedValue === "bob");
  expect(underBob).not.toHaveLength(0);
  expect(underBob.flatMap(({ results }) => results)).toEqual([]);
});

it("does not call a search that found nobody a failure", async () => {
  readSearchUsers.mockResolvedValueOnce(foundPeople());
  const { result, type } = renderSearch();

  await type("zzz");

  expect(result.current).toMatchObject({ isPending: false, results: [], hasError: false });
});

it("reports a failed search until the box is cleared, and searches the same text again", async () => {
  readSearchUsers.mockResolvedValueOnce(failed);
  const { result, type } = renderSearch();
  await type("ali");
  expect(result.current).toMatchObject({ isPending: false, results: [], hasError: true });

  await type("");
  expect(result.current).toMatchObject({ isPending: false, results: [], hasError: false });

  holdBackAnswer();
  await type("ali");
  expect(result.current).toMatchObject({ isPending: true, hasError: false });
});

it("shows no failure for a search that was given up, also when its text comes back", async () => {
  failOnceGivenUp();
  const { result, shown, type } = renderSearch();

  await type("al");
  await type("ali");
  await type("al");

  expect(readSearchUsers).toHaveBeenCalledTimes(3);
  expect(shown.map(({ hasError }) => hasError)).not.toContain(true);
  expect(result.current).toMatchObject({ isPending: true, hasError: false });
});

it("asks for as many people as the caller wants", async () => {
  holdBackAnswer();
  const { type } = renderSearch(7);

  await type(" ali ");

  expect(readSearchUsers).toHaveBeenCalledExactlyOnceWith(
    { input: { query: "ali" }, first: 7 },
    expect.any(AbortSignal),
  );
});

it("sends nothing for an empty text", async () => {
  const { result, type } = renderSearch();

  await type("  ");

  expect(readSearchUsers).not.toHaveBeenCalled();
  expect(result.current).toMatchObject({ isPending: false, results: [], hasError: false });
});
