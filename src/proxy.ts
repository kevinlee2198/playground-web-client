import { getSessionCookie, parseSetCookieHeader, toCookieOptions } from "better-auth/cookies";
import createMiddleware from "next-intl/middleware";
import type { NextRequest } from "next/server";
import { routing } from "./i18n/routing";
import { auth, withinKeycloakTimeout } from "./lib/auth";
import { env } from "./lib/env";

const handleI18nRouting = createMiddleware(routing);

// Through the handler, not auth.api: in a proxy nextCookies() would write with cookies(),
// and Next then replaces the response's Set-Cookie headers (the locale cookie) with those.
async function callAuth(request: NextRequest, path: string, init: RequestInit = {}) {
  const response = await auth.handler(
    new Request(new URL(`/api/auth${path}`, env.BETTER_AUTH_URL), {
      ...init,
      headers: { ...init.headers, cookie: request.headers.get("cookie") ?? "" },
    }),
  );
  // Not Next's own parser: it drops Max-Age=0, which turns Better Auth's deletions into empty cookies.
  const cookies = [...parseSetCookieHeader(response.headers.get("set-cookie") ?? "")];
  for (const [name, cookie] of cookies) {
    if (cookie["max-age"] === 0) request.cookies.delete(name);
    else request.cookies.set(name, cookie.value);
  }
  return cookies;
}

// Server components cannot set cookies, so the proxy renews them and hands them to the render.
async function renewAuthCookies(request: NextRequest) {
  const session = await callAuth(request, "/get-session");
  const tokens = await withinKeycloakTimeout(
    callAuth(request, "/get-access-token?provider=keycloak", {
      method: "POST",
      headers: { "content-type": "application/json", origin: env.BETTER_AUTH_URL },
      body: JSON.stringify({ useAccountCookie: true }),
    }),
  ).catch(() => []);
  return [...session, ...tokens];
}

export default async function proxy(request: NextRequest) {
  const renewed =
    request.method === "GET" && getSessionCookie(request) ? await renewAuthCookies(request) : [];

  const response = handleI18nRouting(request);
  for (const [name, cookie] of renewed) {
    response.cookies.set(name, cookie.value, toCookieOptions(cookie));
  }
  return response;
}

export const config = {
  matcher: "/((?!api|trpc|_next|_vercel|.*\\..*).*)",
};
