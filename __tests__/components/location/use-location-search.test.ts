import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useLocationSearch } from "@/components/location/use-location-search";

const DEBOUNCE_MS = 500;

function suggestion(displayName: string) {
  return {
    id: displayName,
    displayName,
    address: { city: displayName, country: "USA" },
    coordinates: { latitude: 42.36, longitude: -71.06 },
  };
}

let answers: ((displayName: string) => void)[];
const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.useFakeTimers();
  answers = [];
  fetchMock.mockReset();
  fetchMock.mockImplementation(
    (_url, init) =>
      new Promise((resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
        answers.push((displayName) =>
          resolve(Response.json({ suggestions: [suggestion(displayName)] })),
        );
      }),
  );
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const wait = () => act(() => vi.advanceTimersByTimeAsync(DEBOUNCE_MS));

it("sends one request for text typed without a pause", async () => {
  const { result } = renderHook(() => useLocationSearch());

  act(() => result.current.search("Bost"));
  act(() => result.current.search("Boston"));
  await wait();

  expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(["/api/geocode/search?q=Boston"]);
});

it("ignores an older answer that arrives after a newer one", async () => {
  const { result } = renderHook(() => useLocationSearch());
  act(() => result.current.search("Bost"));
  await wait();
  act(() => result.current.search("Austin"));
  await wait();

  await act(async () => answers[1]("Austin"));
  await act(async () => answers[0]("Boston"));

  expect(result.current.suggestions.map((s) => s.displayName)).toEqual(["Austin"]);
});

it("sends nothing when the text is cleared before the wait is over", async () => {
  const { result } = renderHook(() => useLocationSearch());

  act(() => result.current.search("Boston"));
  act(() => result.current.clearSuggestions());
  await wait();

  expect(fetchMock).not.toHaveBeenCalled();
});

it("ignores an answer that arrives after the text was cleared", async () => {
  const { result } = renderHook(() => useLocationSearch());
  act(() => result.current.search("Boston"));
  await wait();

  act(() => result.current.clearSuggestions());
  await act(async () => answers[0]("Boston"));

  expect(result.current).toMatchObject({ suggestions: [], isLoading: false, hasSearched: false });
});
