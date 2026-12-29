import { renderHook, waitFor } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useUserLocation } from "@/features/find-games/use-user-location";

const onFound = vi.fn();

const getCurrentPosition = vi.fn((success: PositionCallback) => {
  success({ coords: { latitude: 30.2672, longitude: -97.7431 } } as GeolocationPosition);
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("navigator", {
    ...navigator,
    geolocation: { getCurrentPosition },
    permissions: { query: vi.fn().mockResolvedValue({ state: "granted" }) },
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("useUserLocation", () => {
  it("finishes detection and reports the location under StrictMode", async () => {
    const { result } = renderHook(() => useUserLocation({ skip: false, onFound }), { wrapper: StrictMode });

    await waitFor(() => expect(result.current.completed).toBe(true));
    expect(onFound).toHaveBeenCalledExactlyOnceWith({
      latitude: 30.2672,
      longitude: -97.7431,
      locationName: null,
    });
  });

  it("does not detect again after it has finished when skip turns off again", async () => {
    const { result, rerender } = renderHook(
      ({ skip }: { skip: boolean }) => useUserLocation({ skip, onFound }),
      { initialProps: { skip: false } },
    );
    await waitFor(() => expect(result.current.completed).toBe(true));

    rerender({ skip: true });
    rerender({ skip: false });
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(getCurrentPosition).toHaveBeenCalledTimes(1);
    expect(onFound).toHaveBeenCalledTimes(1);
  });

  it("does not detect when the page opened with a location that is cleared later", async () => {
    const { rerender } = renderHook(
      ({ skip }: { skip: boolean }) => useUserLocation({ skip, onFound }),
      { initialProps: { skip: true } },
    );

    rerender({ skip: false });
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(getCurrentPosition).not.toHaveBeenCalled();
    expect(onFound).not.toHaveBeenCalled();
  });
});
