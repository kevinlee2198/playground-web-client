import { renderHook, waitFor } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useUserLocation } from "@/hooks/use-user-location";

const replace = vi.hoisted(() => vi.fn());

vi.mock("@/i18n/navigation", () => ({
  useRouter: () => ({ replace }),
  usePathname: () => "/games",
}));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams("tab=discover"),
}));

const getCurrentPosition = vi.fn((success: PositionCallback) => {
  success({ coords: { latitude: 30.2672, longitude: -97.7431 } } as GeolocationPosition);
});

beforeEach(() => {
  vi.stubGlobal("navigator", {
    ...navigator,
    geolocation: { getCurrentPosition },
    permissions: { query: vi.fn().mockResolvedValue({ state: "granted" }) },
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("useUserLocation", () => {
  it("finishes detection and puts the location in the URL under StrictMode", async () => {
    const { result } = renderHook(() => useUserLocation(), { wrapper: StrictMode });

    await waitFor(() => expect(result.current.completed).toBe(true));
    expect(replace).toHaveBeenCalledWith(
      "/games?tab=discover&lat=30.2672&lng=-97.7431",
      { scroll: false },
    );
  });

  it("does not detect again after it has finished when skip turns off again", async () => {
    const { result, rerender } = renderHook(
      ({ skip }: { skip: boolean }) => useUserLocation({ skip }),
      { initialProps: { skip: false } },
    );
    await waitFor(() => expect(result.current.completed).toBe(true));

    rerender({ skip: true });
    rerender({ skip: false });
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(getCurrentPosition).toHaveBeenCalledTimes(1);
    expect(replace).toHaveBeenCalledTimes(1);
  });
});
