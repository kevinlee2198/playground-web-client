import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { usePositionNearby } from "@/features/game-page/form/use-position-nearby";

const DEVICE = { latitude: 30.2672, longitude: -97.7431 };
const ESTIMATE = { latitude: 42.36, longitude: -71.06 };

const getCurrentPosition = vi.fn((found: PositionCallback) =>
  found({ coords: DEVICE } as GeolocationPosition),
);
const fetchMock = vi.fn<typeof fetch>();

function browser(permissions?: { query: () => Promise<{ state: string }> }) {
  vi.stubGlobal("navigator", { geolocation: { getCurrentPosition }, permissions });
}

beforeEach(() => {
  vi.clearAllMocks();
  fetchMock.mockImplementation(async () => Response.json({ ...ESTIMATE, locationName: "Boston" }));
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

async function lookTwice() {
  const { result } = renderHook(() => usePositionNearby());
  await act(() => result.current.look());
  await act(() => result.current.look());
  return result.current.near;
}

it.each([
  ["has not been asked yet", { query: async () => ({ state: "prompt" }) }],
  ["was told no", { query: async () => ({ state: "denied" }) }],
  ["cannot say whether it was allowed", undefined],
])("never asks for the device's position when the browser %s, and estimates it once", async (_when, permissions) => {
  browser(permissions);

  expect(await lookTwice()).toEqual(ESTIMATE);
  expect(getCurrentPosition).not.toHaveBeenCalled();
  expect(fetchMock.mock.calls).toEqual([["/api/geocode/ip"]]);
});

it("takes the device's position when the person has already allowed it", async () => {
  browser({ query: async () => ({ state: "granted" }) });

  expect(await lookTwice()).toEqual(DEVICE);
  expect(getCurrentPosition).toHaveBeenCalledOnce();
  expect(fetchMock).not.toHaveBeenCalled();
});

it("goes without a position when nothing can be found out", async () => {
  browser(undefined);
  fetchMock.mockResolvedValue(new Response(null, { status: 404 }));

  expect(await lookTwice()).toBeNull();
});
