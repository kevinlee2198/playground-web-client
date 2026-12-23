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

interface PersonalToken {
  token: string;
  expiresAt: number | null;
  subject: string | null;
  session: string;
}

export type TokenResult =
  | ({ kind: "token"; keep: () => Promise<void> } & PersonalToken)
  | { kind: "noSession" }
  | { kind: "unavailable" }
  | { kind: "refused"; session: string };

type StoredToken =
  | ({ kind: "stored" } & PersonalToken)
  | Exclude<TokenResult, { kind: "token" }>;

export class SignedOutError extends Error {
  readonly #session: string | null;

  constructor(session: string | null) {
    super("The session has ended");
    this.#session = session;
  }

  get session() {
    return this.#session;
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

function usable(personal: PersonalToken, renewed: RenewedTokens | null = null): TokenResult {
  const { token, expiresAt, subject, session } = personal;
  return { kind: "token", token, expiresAt, subject, session, keep: () => keepSession(renewed) };
}

async function readStoredToken(headers: Headers): Promise<StoredToken> {
  try {
    const stored = await readStoredSession(headers);
    if (!stored) return { kind: "noSession" };
    const { accessToken: token, expiresAt, subject, user } = stored;
    return token
      ? { kind: "stored", token, expiresAt, subject, session: user.id }
      : { kind: "refused", session: user.id };
  } catch (error) {
    console.warn("[access-token] Reading the session failed:", reasonOf(error));
    return { kind: "unavailable" };
  }
}

async function renewAtKeycloak(
  headers: Headers,
  { subject, session }: PersonalToken,
  refusedToken?: string,
): Promise<TokenResult> {
  try {
    const renewed = await renewKeycloakTokens(headers, refusedToken);
    const expiresAt = renewed.accessTokenExpiresAt?.getTime() ?? null;
    return renewed.accessToken && !hasExpired(expiresAt)
      ? usable({ token: renewed.accessToken, expiresAt, subject, session }, renewed)
      : { kind: "unavailable" };
  } catch (error) {
    console.warn("[access-token] Renewing the token failed:", reasonOf(error));
    return endsSession(error) ? { kind: "refused", session } : { kind: "unavailable" };
  }
}

export async function readToken(): Promise<TokenResult> {
  const headers = await currentCookieHeaders();
  const stored = await readStoredToken(headers);
  if (stored.kind !== "stored") return stored;
  const { expiresAt } = stored;
  if (!isExpiring(expiresAt)) return usable(stored);
  if (await canStoreCookies()) return renewAtKeycloak(headers, stored);
  return hasExpired(expiresAt) ? { kind: "unavailable" } : usable(stored);
}

export async function renewToken(
  refusedToken: string,
): Promise<TokenResult | { kind: "cannotStore" }> {
  const headers = await currentCookieHeaders();
  const stored = await readStoredToken(headers);
  if (stored.kind !== "stored") return stored;
  const { token, expiresAt } = stored;
  if (token !== refusedToken && !hasExpired(expiresAt)) return usable(stored);
  return (await canStoreCookies())
    ? renewAtKeycloak(headers, stored, refusedToken)
    : { kind: "cannotStore" };
}
