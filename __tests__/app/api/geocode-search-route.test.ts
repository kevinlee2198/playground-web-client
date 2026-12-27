// @vitest-environment node
import { NextRequest } from "next/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const KEY = "secret-key";
const TYPED = "12 Private Lane";
const fetchMock = vi.fn<typeof fetch>();
const log = vi.spyOn(console, "error");

beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("GEOAPIFY_API_KEY", KEY);
  log.mockImplementation(() => {});
});

afterEach(() => {
  fetchMock.mockReset();
  log.mockReset();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

async function search(q: string) {
  const { GET } = await import("@/app/api/geocode/search/route");
  const response = await GET(
    new NextRequest(`http://localhost:3000/api/geocode/search?${new URLSearchParams({ q })}`),
  );
  return { status: response.status, text: await response.text() };
}

const UNAVAILABLE = {
  status: 502,
  text: JSON.stringify({ error: "Geocoding service unavailable" }),
};

it("answers with the suggestions and nothing else of Geoapify's answer", async () => {
  fetchMock.mockResolvedValueOnce(
    Response.json({
      results: [
        {
          place_id: "place-1",
          formatted: "Berlin, Germany",
          city: "Berlin",
          country: "Germany",
          lat: 52.52,
          lon: 13.4,
          timezone: { name: "Europe/Berlin" },
        },
      ],
      query: { text: "berlin", apiKey: KEY },
    }),
  );

  const { status, text } = await search("berlin");

  expect(status).toBe(200);
  expect(text).not.toContain(KEY);
  expect(JSON.parse(text)).toEqual({
    suggestions: [
      {
        id: "place-1",
        displayName: "Berlin, Germany",
        address: { city: "Berlin", country: "Germany" },
        coordinates: { latitude: 52.52, longitude: 13.4 },
      },
    ],
  });
});

it("asks nobody about a text too long to be an address", async () => {
  expect(await search("a".repeat(201))).toEqual({
    status: 200,
    text: JSON.stringify({ suggestions: [] }),
  });
  expect(fetchMock).not.toHaveBeenCalled();
});

it("without a key asks nobody and names the variable in the log", async () => {
  vi.stubEnv("GEOAPIFY_API_KEY", "");

  expect(await search(TYPED)).toEqual(UNAVAILABLE);
  expect(fetchMock).not.toHaveBeenCalled();
  expect(log.mock.calls).toEqual([["Geocoding search failed: GEOAPIFY_API_KEY is not set"]]);
});

it.each([
  {
    why: "refuses the key",
    answer: () => Response.json({ message: `Invalid apiKey ${KEY}` }, { status: 401 }),
    logged: "Geoapify answered with status 401",
  },
  {
    why: "has had too many requests",
    answer: () => new Response(null, { status: 429 }),
    logged: "Geoapify answered with status 429",
  },
  {
    why: "is down",
    answer: () => new Response(null, { status: 503 }),
    logged: "Geoapify answered with status 503",
  },
  {
    why: "sends something unreadable",
    answer: () => new Response(`${KEY} ${TYPED}`),
    logged: "Geoapify's answer could not be read",
  },
])("fails and logs only the reason when Geoapify $why", async ({ answer, logged }) => {
  fetchMock.mockResolvedValueOnce(answer());

  expect(await search(TYPED)).toEqual(UNAVAILABLE);
  expect(log.mock.calls).toEqual([[`Geocoding search failed: ${logged}`]]);
});
