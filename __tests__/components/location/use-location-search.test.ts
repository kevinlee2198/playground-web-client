import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useLocationSearch } from "@/components/location/use-location-search";

const DELAY_MS = 500;
const AUSTIN = { latitude: 30.27, longitude: -97.74 };

function answerOf(...names: string[]) {
  return {
    places: names.map((name) => ({
      place: { name, address: { city: name, country: "USA" }, coordinates: null, venue: null },
      mapPlaceId: null,
    })),
    mapFailed: false,
  };
}

let answers: ((answer: object | null) => void)[];
const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.useFakeTimers();
  answers = [];
  fetchMock.mockReset();
  fetchMock.mockImplementation(
    () =>
      new Promise((resolve) => {
        answers.push((data) =>
          resolve(Response.json(data ? { kind: "loaded", data } : { kind: "failed" })),
        );
      }),
  );
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const wait = () => act(() => vi.advanceTimersByTimeAsync(DELAY_MS));

function openField(near: typeof AUSTIN | null = null) {
  const { result, rerender } = renderHook((at: typeof AUSTIN | null) => useLocationSearch(at), {
    initialProps: near,
  });
  return { result, rerender, type: (text: string) => act(() => result.current.search(text)) };
}

const names = ({ answer }: ReturnType<typeof useLocationSearch>) =>
  answer?.places.map(({ name }) => name);

const sent = () =>
  fetchMock.mock.calls.map(([address, init]) => [address, JSON.parse(String(init?.body))]);

it("sends one request for text typed without a pause, and the text not in its address", async () => {
  const { type } = openField(AUSTIN);

  type("Bost");
  type(" Boston ");
  await wait();

  expect(sent()).toEqual([
    ["/api/read/place-search", { input: { text: "Boston", near: AUSTIN } }],
  ]);
});

it("asks from the second letter on", async () => {
  const { result, type } = openField();

  type(" b ");
  await wait();
  expect(fetchMock).not.toHaveBeenCalled();
  expect(result.current.isPending).toBe(false);

  type("bo");
  await wait();
  expect(fetchMock).toHaveBeenCalledOnce();
});

it("prefers places near a position that became known while the text was typed, without asking again", async () => {
  const { type, rerender } = openField();

  type("Boston");
  rerender(AUSTIN);
  await wait();
  rerender(null);
  await wait();

  expect(sent()).toEqual([
    ["/api/read/place-search", { input: { text: "Boston", near: AUSTIN } }],
  ]);
});

it("ignores an older answer that arrives after a newer one", async () => {
  const { result, type } = openField();
  type("Bost");
  await wait();
  type("Austin");
  await wait();

  await act(async () => answers[1](answerOf("Austin")));
  await act(async () => answers[0](answerOf("Boston")));

  expect(names(result.current)).toEqual(["Austin"]);
});

it("ignores an older answer while the newer text is still being searched", async () => {
  const { result, type } = openField();
  type("Bost");
  await wait();
  type("Austin");
  await act(async () => answers[0](answerOf("Boston")));

  expect(result.current).toMatchObject({ answer: null, isPending: true });
});

it("keeps the places that were found until the next answer has arrived", async () => {
  const { result, type } = openField();
  type("Bost");
  await wait();
  await act(async () => answers[0](answerOf("Boston")));
  expect(result.current.isPending).toBe(false);

  type("Boston C");
  expect(result.current.isPending).toBe(true);
  expect(names(result.current)).toEqual(["Boston"]);
});

it("sends nothing when the text is cleared before the wait is over", async () => {
  const { type } = openField();

  type("Boston");
  type("");
  await wait();

  expect(fetchMock).not.toHaveBeenCalled();
});

it("ignores an answer that arrives after the text was cleared", async () => {
  const { result, type } = openField();
  type("Boston");
  await wait();

  type("");
  await act(async () => answers[0](answerOf("Boston")));

  expect(result.current).toMatchObject({ answer: null, isPending: false });
});

it("says of a search without an answer the same as of a map that failed", async () => {
  const { result, type } = openField();
  type("Boston");
  await wait();
  await act(async () => answers[0](null));

  expect(result.current).toMatchObject({
    answer: { places: [], mapFailed: true },
    isPending: false,
  });
});
