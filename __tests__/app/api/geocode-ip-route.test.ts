// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { GET } from "@/app/api/geocode/ip/route";

const fetchMock = vi.fn<typeof fetch>(async () =>
  Response.json({ city: "Austin", region: "Texas", loc: "30.27,-97.74" }),
);

beforeEach(() => {
  fetchMock.mockClear();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("IPINFO_TOKEN", "");
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

function askFrom(address: string) {
  return GET(
    new Request("http://app.test/api/geocode/ip", { headers: { "x-forwarded-for": address } }),
  );
}

it.each(["172.15.0.1", "2001:db8::1"])("estimates where %s is", async (address) => {
  const response = await askFrom(address);

  expect(await response.json()).toEqual({
    latitude: 30.27,
    longitude: -97.74,
    locationName: "Austin, Texas",
  });
  expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([`https://ipinfo.io/${address}/json`]);
});

it.each(["127.0.0.1", "::1", "10.1.2.3", "172.16.0.1", "172.31.0.1", "192.168.1.5"])(
  "asks nobody about the local address %s",
  async (address) => {
    expect((await askFrom(address)).ok).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  },
);
