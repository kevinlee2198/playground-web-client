import {
  type CookieAttributes,
  getSessionCookie,
  parseSetCookieHeader,
  toCookieOptions,
} from "better-auth/cookies";
import createMiddleware from "next-intl/middleware";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { routing } from "./i18n/routing";
import {
  auth,
  hasExpired,
  hasSessionEnded,
  isSessionEnding,
  rememberSessionEnd,
  withinKeycloakTimeout,
} from "./lib/auth";
import { env } from "./lib/env";

type SetCookies = [name: string, cookie: CookieAttributes][];

const handleI18nRouting = createMiddleware(routing);

function isMalformed({ nextUrl }: NextRequest) {
  try {
    decodeURIComponent(nextUrl.pathname);
    return false;
  } catch {
    return true;
  }
}

function withPercentSignsEscaped({ url }: NextRequest) {
  const address = new URL(url);
  address.pathname = address.pathname.replaceAll("%", "%25");
  return address;
}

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

async function takeOutSession({ cookies }: NextRequest) {
  const { sessionToken, sessionData, accountData, dontRememberToken } = (await auth.$context)
    .authCookies;
  const taken = [sessionToken, sessionData, accountData, dontRememberToken].map(({ name }) => name);
  for (const { name } of cookies.getAll()) {
    if (taken.includes(name.replace(/\.\d+$/, ""))) cookies.delete(name);
  }
}

function isFullPageLoad(request: NextRequest) {
  return (request.headers.get("sec-fetch-dest") ?? "document") === "document";
}

// Server components cannot set cookies, so the proxy renews them and hands them to the render.
async function renewAuthCookies(request: NextRequest): Promise<SetCookies> {
  const session = await callAuth(request, "/get-session");
  const tokens = await withinKeycloakTimeout(
    callAuth(request, "/get-access-token?provider=keycloak", {
      method: "POST",
      headers: { "content-type": "application/json", origin: env.BETTER_AUTH_URL },
      body: JSON.stringify({ useAccountCookie: true }),
    }),
  ).catch(() => null);

  if (tokens && isRefused(tokens)) {
    if (isFullPageLoad(request)) await rememberSessionEnd(request.headers);
    await takeOutSession(request);
    return [];
  }
  try {
    if (!(await hasSessionEnded(request.headers))) {
      return [...session.cookies, ...(tokens?.cookies ?? [])];
    }
    await takeOutSession(request);
  } catch (error) {
    console.error(
      "[proxy] Ended session not checked:",
      error instanceof Error ? error.name : "unknown error",
    );
  }
  return [];
}

export default async function proxy(request: NextRequest) {
  // An action sent from a page that does not have it: Next posts it to the path of a route that
  // does, with the brackets unfilled, and drops it when the answer is a redirect.
  if (request.method === "POST" && /^\/\[locale\](\/|$)/.test(request.nextUrl.pathname)) {
    return NextResponse.next();
  }

  // Next answers an address it cannot decode, such as /en/100%, with a bare 500, also after a rewrite.
  if (isMalformed(request)) return NextResponse.redirect(withPercentSignsEscaped(request));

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
