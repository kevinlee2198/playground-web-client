import { test, expect } from "../fixtures/test-fixtures";
import { http, HttpResponse } from "msw";
import { mockGamesListResponse } from "../fixtures/mock-data/games";
import { mockMeResponse } from "../fixtures/mock-data/me";

test.describe("Discover Feed — browser geolocation", () => {
  test("browser-detected location updates URL, refetches with nearLocation, and shows 'Games near you'", async ({
    authenticatedPage,
    context,
    msw,
  }) => {
    const capturedInputs: string[] = [];

    msw.use(
      http.post("*/graphql", async ({ request }) => {
        const body = (await request.json()) as { query: string };
        if (/\bme\s*\{/.test(body.query)) {
          return HttpResponse.json(mockMeResponse());
        }
        if (/\bgames\s*[\(\{]/.test(body.query)) {
          const inputMatch = body.query.match(
            /games\s*\(\s*input:\s*(\{[^]*?\})\s*,/,
          );
          if (inputMatch) capturedInputs.push(inputMatch[1]);
          return HttpResponse.json(mockGamesListResponse());
        }
        return HttpResponse.json({ data: {} });
      }),
    );

    await context.grantPermissions(["geolocation"]);
    await context.setGeolocation({ latitude: 30.2672, longitude: -97.7431 });

    await authenticatedPage.goto("/en/games?tab=discover");

    await authenticatedPage.waitForURL(/lat=.+lng=/);
    await authenticatedPage.waitForLoadState("networkidle");

    expect(authenticatedPage.url()).toMatch(/lat=30\./);
    expect(authenticatedPage.url()).toMatch(/lng=-97\./);
    expect(authenticatedPage.url()).not.toMatch(/[?&]loc=/);

    const lastInput = capturedInputs[capturedInputs.length - 1] ?? "";
    expect(lastInput).toContain("nearLocation");
    expect(lastInput).toContain("latitude: 30.2672");
    expect(lastInput).toContain("longitude: -97.7431");

    const indicator = authenticatedPage
      .locator("text=/Games (everywhere|near)/")
      .first();
    await expect(indicator).toHaveText("Games near you");
    await expect(indicator).not.toHaveText(/Games everywhere/);

    await expect(
      authenticatedPage.getByRole("button", { name: /change/i }),
    ).toBeVisible();
  });
});
