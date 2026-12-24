import { act, renderHook } from "@testing-library/react";
import { useLayoutEffect } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { SearchUsersResult } from "@/lib/types/user";
import { found } from "../helpers/found-users";

const { searchUsers } = vi.hoisted(() => ({
  searchUsers: vi.fn<(query: string) => Promise<SearchUsersResult>>(),
}));

vi.mock("@/components/search/actions", () => ({ searchUsers }));

import { useSearchResults } from "@/hooks/use-search-results";

const ali = found("alice", "Alice");
const bob = found("bob", "Bob");
const nobody: SearchUsersResult = {
  success: true,
  edges: [],
  pageInfo: { hasNextPage: false, endCursor: null },
};
const failed: SearchUsersResult = { success: false, edges: null, pageInfo: null };

function renderSearch() {
  const shown: ReturnType<typeof useSearchResults>[] = [];
  const { result, rerender } = renderHook(
    ({ inputValue }) => {
      const search = useSearchResults(inputValue);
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
  const { promise, resolve } = Promise.withResolvers<SearchUsersResult>();
  searchUsers.mockReturnValueOnce(promise);
  return (answer: SearchUsersResult) => act(async () => resolve(answer));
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
  expect(result.current).toMatchObject({ isPending: false, results: ali.edges, hasError: false });
});

it("ignores an older answer that arrives after a newer one", async () => {
  const answerAli = holdBackAnswer();
  const answerBob = holdBackAnswer();
  const { result, type } = renderSearch();
  await type("ali");
  await type("bob");

  await answerBob(bob);
  await answerAli(ali);

  expect(result.current).toMatchObject({ isPending: false, results: bob.edges });
});

it("does not call a search that found nobody a failure", async () => {
  searchUsers.mockResolvedValueOnce(nobody);
  const { result, type } = renderSearch();

  await type("zzz");

  expect(result.current).toMatchObject({ isPending: false, results: [], hasError: false });
});

it("reports a failed search until the box is cleared, and searches the same text again", async () => {
  searchUsers.mockResolvedValueOnce(failed);
  const { result, type } = renderSearch();
  await type("ali");
  expect(result.current).toMatchObject({ isPending: false, results: [], hasError: true });

  await type("");
  expect(result.current).toMatchObject({ isPending: false, results: [], hasError: false });

  holdBackAnswer();
  await type("ali");
  expect(result.current).toMatchObject({ isPending: true, hasError: false });
});
