import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { GeoapifyProvider } from "@/lib/geocoding/geoapify-provider";

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("GEOAPIFY_API_KEY", "test-key");
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const inTacoma = {
  city: "Tacoma",
  county: "Pierce County",
  state: "Washington",
  state_code: "WA",
  postcode: "98402",
  country: "United States",
  country_code: "us",
  lat: 47.25,
  lon: -122.44,
  timezone: { name: "America/Los_Angeles" },
};

const savedInTacoma = {
  city: "Tacoma",
  state: "Washington",
  postalCode: "98402",
  country: "United States",
};

async function search(...results: object[]) {
  fetchMock.mockResolvedValueOnce(Response.json({ results }));
  return new GeoapifyProvider().search("tacoma", 5);
}

it.each([
  {
    kind: "a street address",
    result: {
      housenumber: "1313",
      street: "Broadway",
      formatted: "1313 Broadway, Tacoma, WA 98402, United States of America",
      result_type: "building",
    },
    street: "1313 Broadway",
  },
  {
    kind: "a street without a house number",
    result: {
      street: "Broadway",
      formatted: "Broadway, Tacoma, WA 98402, United States of America",
      result_type: "street",
    },
    street: "Broadway",
  },
  {
    kind: "a named place, such as a park, a school or a gym",
    result: {
      name: "Example Park",
      street: "Broadway",
      formatted: "Example Park, Broadway, Tacoma, WA 98402, United States of America",
      result_type: "amenity",
    },
    street: "Broadway",
    name: "Example Park",
  },
])("maps $kind", async ({ result, street, name }) => {
  expect(await search({ ...inTacoma, ...result, place_id: "place-1" })).toEqual([
    {
      id: "place-1",
      name,
      displayName: result.formatted,
      address: { ...savedInTacoma, street },
      coordinates: { latitude: 47.25, longitude: -122.44 },
    },
  ]);
});

it("maps a city, which has no street, state or postcode of its own", async () => {
  const [city] = await search({
    place_id: "place-2",
    city: "Berlin",
    country: "Germany",
    formatted: "Berlin, Germany",
    result_type: "city",
    lat: 52.52,
    lon: 13.4,
  });

  expect(city.displayName).toBe("Berlin, Germany");
  expect(city.address).toEqual({ city: "Berlin", country: "Germany" });
});

it.each([
  ["street", { name: "Broadway", street: "Broadway" }],
  ["city", { name: "Tacoma" }],
])("keeps no name that only repeats the %s", async (_part, result) => {
  const [place] = await search({ ...inTacoma, ...result, place_id: "place-5" });

  expect(place.name).toBeUndefined();
});

it("leaves out a result without a city or a country, which a game cannot be saved with", async () => {
  expect(
    await search(
      { ...inTacoma, place_id: "place-3", city: undefined, formatted: "Washington" },
      { ...inTacoma, place_id: "place-4", country: undefined, formatted: "Tacoma" },
    ),
  ).toEqual([]);
});

it.each([
  { part: "name", result: { name: "n" }, limit: 200, kept: "n" },
  { part: "street", result: { street: "s" }, limit: 200, kept: "s" },
  { part: "state", result: { state: "s" }, limit: 100, kept: "s" },
  { part: "postalCode", result: { postcode: "9" }, limit: 20, kept: "9" },
])("leaves out a $part that is longer than a game can be saved with", async ({ part, result, limit, kept }) => {
  const [key] = Object.keys(result);
  const [longest, tooLong] = await search(
    { ...inTacoma, place_id: "place-6", [key]: kept.repeat(limit) },
    { ...inTacoma, place_id: "place-7", [key]: kept.repeat(limit + 1) },
  );

  expect({ ...longest.address, name: longest.name }).toHaveProperty(part, kept.repeat(limit));
  expect({ ...tooLong.address, name: tooLong.name }).toEqual({
    ...savedInTacoma,
    [part]: undefined,
  });
});

it.each(["city", "country"])("leaves out a result whose %s is too long", async (part) => {
  const found = await search(
    { ...inTacoma, place_id: "place-8", [part]: "c".repeat(100) },
    { ...inTacoma, place_id: "place-9", [part]: "c".repeat(101) },
  );

  expect(found.map(({ id }) => id)).toEqual(["place-8"]);
});

it("answers with an empty list when nothing is found", async () => {
  expect(await search()).toEqual([]);
});

it("gives up when no answer comes", async () => {
  const limit = new AbortController();
  const timeout = vi.spyOn(AbortSignal, "timeout").mockReturnValue(limit.signal);
  fetchMock.mockImplementationOnce(
    (_url, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
      }),
  );

  const answer = new GeoapifyProvider().search("tacoma", 5);
  limit.abort(new Error("too slow"));

  await expect(answer).rejects.toThrow("too slow");
  timeout.mockRestore();
});

it("asks for as many results as it is told, without preferring the server's country", async () => {
  await search();

  const url = new URL(String(fetchMock.mock.calls[0][0]));
  expect(url.origin + url.pathname).toBe("https://api.geoapify.com/v1/geocode/autocomplete");
  expect(Object.fromEntries(url.searchParams)).toEqual({
    text: "tacoma",
    limit: "5",
    lang: "en",
    bias: "countrycode:none",
    format: "json",
    apiKey: "test-key",
  });
});
