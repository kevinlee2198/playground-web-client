import {
  type CookieAttributes,
  getSessionCookie,
  parseSetCookieHeader,
  toCookieOptions,
} from "better-auth/cookies";
import createMiddleware from "next-intl/middleware";
import type { NextRequest } from "next/server";
import { z } from "zod";
import { routing } from "./i18n/routing";
import {
  auth,
  hasExpired,
  isSessionEnding,
  rememberSessionEnd,
  withinKeycloakTimeout,
} from "./lib/auth";
import { env } from "./lib/env";

type SetCookies = [name: string, cookie: CookieAttributes][];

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
  const body: unknown = await response.json().catch(() => undefined);
  return { status: response.status, body, cookies };
}

const tokenAnswer = z.object({
  code: z.string().optional(),
  accessToken: z.string().optional(),
  accessTokenExpiresAt: z.coerce.date().optional(),
});

function isRefused({ status, body }: { status: number; body: unknown }) {
  const { data } = tokenAnswer.safeParse(body);
  if (status !== 200) return isSessionEnding(status, data?.code);
  if (!data) return false;
  return !data.accessToken || hasExpired(data.accessTokenExpiresAt?.getTime());
}

async function deletionsOf(request: NextRequest): Promise<SetCookies> {
  const { sessionToken, sessionData, accountData, dontRememberToken } = (await auth.$context)
    .authCookies;
  const kinds = [sessionToken, sessionData, accountData, dontRememberToken];
  return request.cookies.getAll().flatMap(({ name }): SetCookies => {
    const kind = kinds.find((cookie) => cookie.name === name.replace(/\.\d+$/, ""));
    if (!kind) return [];
    const { path, domain, secure, httpOnly } = kind.attributes;
    return [[name, { value: "", "max-age": 0, path, domain, secure, httponly: httpOnly }]];
  });
}

function isFullPageLoad(request: NextRequest) {
  return (request.headers.get("sec-fetch-dest") ?? "document") === "document";
}

// Server components cannot set cookies, so the proxy renews them and hands them to the render.
async function renewAuthCookies(request: NextRequest): Promise<SetCookies> {
  const deletions = await deletionsOf(request);
  const headers = new Headers({ cookie: request.headers.get("cookie") ?? "" });
  const session = await callAuth(request, "/get-session");
  const tokens = await withinKeycloakTimeout(
    callAuth(request, "/get-access-token?provider=keycloak", {
      method: "POST",
      headers: { "content-type": "application/json", origin: env.BETTER_AUTH_URL },
      body: JSON.stringify({ useAccountCookie: true }),
    }),
  ).catch(() => null);

  if (tokens && isRefused(tokens)) {
    for (const [name] of await deletionsOf(request)) request.cookies.delete(name);
    if (!isFullPageLoad(request)) return [];
    await rememberSessionEnd(headers);
    return deletions;
  }
  return [...session.cookies, ...(tokens?.cookies ?? [])];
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
  matcher: [
    "/((?!api|trpc|_next|_vercel|.*\\..*).*)",
    "/:locale(en)/:path*",
    "/user/:username",
  ],
};
