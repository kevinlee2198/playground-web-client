import { cookies } from "next/headers";
import {
  endsSession,
  hasExpired,
  isExpiring,
  readStoredSession,
  renewKeycloakTokens,
  storeSession,
  type RenewedTokens,
  type StoredSession,
} from "@/lib/auth";

export type TokenResult =
  | { kind: "token"; token: string; expiresAt: number | null; keep: () => Promise<void> }
  | { kind: "noSession" }
  | { kind: "unavailable" }
  | { kind: "refused" };

type StoredToken =
  | { kind: "stored"; token: string; expiresAt: number | null }
  | Exclude<TokenResult, { kind: "token" }>;

export class SignedOutError extends Error {
  constructor() {
    super("The session has ended");
  }
}

export async function currentCookieHeaders(): Promise<Headers> {
  const pairs = (await cookies())
    .getAll()
    .filter(({ value }) => value)
    .map(({ name, value }) => `${name}=${encodeURIComponent(value)}`);
  return new Headers({ cookie: pairs.join("; ") });
}

export async function currentSession(): Promise<StoredSession | null> {
  return readStoredSession(await currentCookieHeaders());
}

export async function canStoreCookies(): Promise<boolean> {
  const store = await cookies();
  try {
    // @ts-expect-error Next refuses the write or fails on the missing name, and stores nothing
    store.set(undefined);
    return true;
  } catch (error) {
    return error instanceof TypeError;
  }
}

function reasonOf(error: unknown) {
  return error instanceof Error ? error.message : "unknown error";
}

async function tokensToKeep(headers: Headers, renewed: RenewedTokens | null) {
  if (renewed && !isExpiring(renewed.accessTokenExpiresAt?.getTime())) return renewed;
  if (!(await canStoreCookies())) return renewed;
  const stored = await readStoredSession(headers);
  return isExpiring(stored?.expiresAt) ? renewKeycloakTokens(headers) : null;
}

async function keepSession(renewed: RenewedTokens | null) {
  try {
    const headers = await currentCookieHeaders();
    await storeSession(headers, await tokensToKeep(headers, renewed));
  } catch (error) {
    console.error("[access-token] Storing the session failed:", reasonOf(error));
  }
}

function usable(
  token: string,
  expiresAt: number | null,
  renewed: RenewedTokens | null = null,
): TokenResult {
  return { kind: "token", token, expiresAt, keep: () => keepSession(renewed) };
}

async function readStoredToken(headers: Headers): Promise<StoredToken> {
  try {
    const session = await readStoredSession(headers);
    if (!session) return { kind: "noSession" };
    const { accessToken, expiresAt } = session;
    return accessToken ? { kind: "stored", token: accessToken, expiresAt } : { kind: "refused" };
  } catch (error) {
    console.warn("[access-token] Reading the session failed:", reasonOf(error));
    return { kind: "unavailable" };
  }
}

async function renewAtKeycloak(headers: Headers, refusedToken?: string): Promise<TokenResult> {
  try {
    const renewed = await renewKeycloakTokens(headers, refusedToken);
    const expiresAt = renewed.accessTokenExpiresAt?.getTime() ?? null;
    return renewed.accessToken && !hasExpired(expiresAt)
      ? usable(renewed.accessToken, expiresAt, renewed)
      : { kind: "unavailable" };
  } catch (error) {
    console.warn("[access-token] Renewing the token failed:", reasonOf(error));
    return { kind: endsSession(error) ? "refused" : "unavailable" };
  }
}

export async function readToken(): Promise<TokenResult> {
  const headers = await currentCookieHeaders();
  const stored = await readStoredToken(headers);
  if (stored.kind !== "stored") return stored;
  const { token, expiresAt } = stored;
  if (!isExpiring(expiresAt)) return usable(token, expiresAt);
  if (await canStoreCookies()) return renewAtKeycloak(headers);
  return hasExpired(expiresAt) ? { kind: "unavailable" } : usable(token, expiresAt);
}

export async function renewToken(
  refusedToken: string,
): Promise<TokenResult | { kind: "cannotStore" }> {
  const headers = await currentCookieHeaders();
  const stored = await readStoredToken(headers);
  if (stored.kind !== "stored") return stored;
  const { token, expiresAt } = stored;
  if (token !== refusedToken && !hasExpired(expiresAt)) return usable(token, expiresAt);
  return (await canStoreCookies())
    ? renewAtKeycloak(headers, refusedToken)
    : { kind: "cannotStore" };
}
