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

export interface Viewer {
  subject: string;
  session: string;
  name: string;
}

interface PersonalToken extends Viewer {
  token: string;
  expiresAt: number | null;
}

export type TokenResult =
  | ({ kind: "token"; keep: () => Promise<void> } & PersonalToken)
  | { kind: "unavailable"; viewer: Viewer | null }
  | { kind: "noSession" }
  | { kind: "refused"; session: string };

type StoredToken =
  | ({ kind: "stored"; stored: StoredSession } & PersonalToken)
  | Exclude<TokenResult, { kind: "token" }>;

type RenderResult = Exclude<TokenResult, { kind: "refused" }>;

interface RenderAnswer {
  result: RenderResult;
  stored: StoredSession | null;
}

const RENDER_ANSWERS = Symbol.for("playground.render-answers");

const globalStore = globalThis as {
  [RENDER_ANSWERS]?: WeakMap<object, Promise<RenderAnswer>>;
};
const renderAnswers = (globalStore[RENDER_ANSWERS] ??= new WeakMap());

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

function usable(personal: PersonalToken, renewed: RenewedTokens | null = null): RenderResult {
  const { token, expiresAt, subject, session, name } = personal;
  return {
    kind: "token",
    token,
    expiresAt,
    subject,
    session,
    name,
    keep: () => keepSession(renewed),
  };
}

function withoutToken({ subject, session, name }: Viewer): RenderResult {
  return { kind: "unavailable", viewer: { subject, session, name } };
}

async function readStoredToken(headers: Headers): Promise<StoredToken> {
  try {
    const stored = await readStoredSession(headers);
    if (!stored) return { kind: "noSession" };
    const { accessToken: token, expiresAt, subject, session, user } = stored;
    return token && subject
      ? { kind: "stored", stored, token, expiresAt, subject, session, name: user.name }
      : { kind: "refused", session };
  } catch (error) {
    console.warn("[access-token] Reading the session failed:", reasonOf(error));
    return { kind: "unavailable", viewer: null };
  }
}

async function renewAtKeycloak(
  headers: Headers,
  viewer: Viewer,
  refusedToken?: string,
): Promise<TokenResult> {
  try {
    const renewed = await renewKeycloakTokens(headers, refusedToken);
    const expiresAt = renewed.accessTokenExpiresAt?.getTime() ?? null;
    return renewed.accessToken && !hasExpired(expiresAt)
      ? usable({ ...viewer, token: renewed.accessToken, expiresAt }, renewed)
      : withoutToken(viewer);
  } catch (error) {
    console.warn("[access-token] Renewing the token failed:", reasonOf(error));
    return endsSession(error)
      ? { kind: "refused", session: viewer.session }
      : withoutToken(viewer);
  }
}

async function answerRender(): Promise<RenderAnswer> {
  const found = await readStoredToken(await currentCookieHeaders());
  switch (found.kind) {
    case "stored":
      return {
        result: hasExpired(found.expiresAt) ? withoutToken(found) : usable(found),
        stored: found.stored,
      };
    case "refused":
      return { result: { kind: "noSession" }, stored: null };
    default:
      return { result: found, stored: null };
  }
}

async function heldAnswer(): Promise<RenderAnswer | null> {
  const renderKey = await cookies();
  if (await canStoreCookies()) return null;
  const held = renderAnswers.get(renderKey);
  if (held) return held;
  const answer = answerRender();
  renderAnswers.set(renderKey, answer);
  return answer;
}

export async function currentSession(): Promise<StoredSession | null> {
  const held = await heldAnswer();
  if (!held) return readStoredSession(await currentCookieHeaders());
  const { result, stored } = held;
  if (result.kind === "unavailable" && !result.viewer) {
    throw new Error("The session could not be read");
  }
  return stored;
}

export async function readToken(): Promise<TokenResult> {
  const held = await heldAnswer();
  if (held) return held.result;
  const headers = await currentCookieHeaders();
  const stored = await readStoredToken(headers);
  if (stored.kind !== "stored") return stored;
  return isExpiring(stored.expiresAt) ? renewAtKeycloak(headers, stored) : usable(stored);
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
