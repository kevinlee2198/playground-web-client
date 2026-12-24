// @vitest-environment node
import "next/dist/server/node-environment-baseline";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { startKeycloakStub, type KeycloakStub } from "../../../tests/fixtures/keycloak-stub";
import { APP_URL, createCookieJar, loadAuth } from "../../helpers/keycloak-auth";
import { runRouteHandler } from "../../helpers/next-request";

let keycloak: KeycloakStub;

beforeAll(async () => {
  keycloak = await startKeycloakStub();
  await loadAuth(keycloak);
});

afterAll(async () => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  await keycloak.close();
});

it.each([
  ["current-user", () => import("@/app/api/read/current-user/route")],
  ["notifications", () => import("@/app/api/read/notifications/route")],
])(
  "%s asks for a sign-in and sends nothing when there is no session",
  async (path, load) => {
    const { GET } = await load();
    const send = vi.fn();
    vi.stubGlobal("fetch", send);

    const response = await runRouteHandler(createCookieJar(), () =>
      GET(new NextRequest(`${APP_URL}/api/read/${path}?variables=%7B%7D`)),
    );

    expect(await response.json()).toEqual({ kind: "signIn" });
    expect(send).not.toHaveBeenCalled();
  },
);
