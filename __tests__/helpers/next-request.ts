import "next/dist/server/node-environment-baseline";
import { createRequire } from "node:module";
import { after } from "next/server";
import { vi } from "vitest";
import { APP_URL, type CookieJar } from "./keycloak-auth";

const require = createRequire(import.meta.url);
const { workAsyncStorage } = require("next/dist/server/app-render/work-async-storage.external");
const { workUnitAsyncStorage } = require("next/dist/server/app-render/work-unit-async-storage.external");
const { AfterContext } = require("next/dist/server/after/after-context");
const {
  createRequestStoreForAPI,
  createRequestStoreForRender,
  synchronizeMutableCookies,
} = require("next/dist/server/async-storage/request-store");
const { IncrementalCache } = require("next/dist/server/lib/incremental-cache");
const { createPatchedFetcher } = require("next/dist/server/lib/patch-fetch");
const { appendMutableCookies } = require("next/dist/server/web/spec-extension/adapters/request-cookies");

const PREVIEW = { previewModeId: "", previewModeSigningKey: "", previewModeEncryptionKey: "" };

interface WorkStore {
  route: string;
  pathWasRevalidated?: number;
  afterContext?: object;
}

function createWorkStore(): WorkStore {
  return { route: "/[locale]/games" };
}

function run<T>(workStore: WorkStore, store: object, work: () => Promise<T>): Promise<T> {
  return workAsyncStorage.run(workStore, () => workUnitAsyncStorage.run(store, work));
}

function pageStore(headers: Headers, setCookies: Headers) {
  return createRequestStoreForRender(
    { cookie: headers.get("cookie") ?? "" },
    undefined,
    new URL(`${APP_URL}/en/games`),
    {},
    undefined,
    (cookies: string[]) => {
      setCookies.delete("set-cookie");
      cookies.forEach((cookie) => setCookies.append("set-cookie", cookie));
    },
    PREVIEW,
    false,
  );
}

export async function runServerAction<T, R = void>(
  jar: CookieJar,
  action: () => Promise<T>,
  render?: () => Promise<R>,
) {
  const responseHeaders = new Headers();
  const workStore = createWorkStore();
  const store = pageStore(jar.headers(), responseHeaders);
  store.phase = "action";
  const result = await run(workStore, store, action);
  store.phase = "render";
  synchronizeMutableCookies(store);
  const rendersPage = workStore.pathWasRevalidated !== undefined;
  const rendered = render && (await run(workStore, store, render));
  jar.absorb(responseHeaders);
  return { result, rendered, rendersPage, responseHeaders };
}

export async function runPageRender<T>(headers: Headers, render: () => Promise<T>) {
  const responseHeaders = new Headers();
  const result = await run(createWorkStore(), pageStore(headers, responseHeaders), render);
  return { result, responseHeaders };
}

export function runStaticGeneration<T>(render: () => Promise<T>): Promise<T> {
  return run(createWorkStore(), { type: "prerender-legacy", phase: "render" }, render);
}

export async function runRouteHandler(jar: CookieJar, handler: () => Promise<Response>) {
  const store = createRequestStoreForAPI(
    new Request(`${APP_URL}/api/route`, { headers: jar.headers() }),
    new URL(`${APP_URL}/api/route`),
    undefined,
    undefined,
    PREVIEW,
  );
  const response = await run(createWorkStore(), store, handler);
  const headers = new Headers(response.headers);
  appendMutableCookies(headers, store.mutableCookies);
  jar.absorb(headers);
  return new Response(response.body, { status: response.status, headers });
}

export async function runAfterAction<T>(jar: CookieJar, task: () => Promise<T>): Promise<T> {
  const background: Promise<unknown>[] = [];
  const closeListeners: (() => void)[] = [];
  const workStore = createWorkStore();
  workStore.afterContext = new AfterContext({
    waitUntil: (promise: Promise<unknown>) => background.push(promise),
    onClose: (listener: () => void) => closeListeners.push(listener),
    onTaskError: undefined,
  });
  const store = pageStore(jar.headers(), new Headers());
  store.phase = "action";
  const outcome = Promise.withResolvers<T>();
  await run(workStore, store, async () => after(() => task().then(outcome.resolve, outcome.reject)));
  closeListeners.forEach((listener) => listener());
  await Promise.all(background);
  return outcome.promise;
}

function createFetchCache() {
  const entries = new Map<string, object>();
  return new IncrementalCache({
    dev: false,
    minimalMode: false,
    requestHeaders: {},
    previewProps: PREVIEW,
    prerenderManifest: { version: 4, routes: {}, dynamicRoutes: {}, notFoundRoutes: [], preview: PREVIEW },
    CurCacheHandler: class {
      get = async (key: string) => entries.get(key) ?? null;
      set = async (key: string, value: object) => {
        entries.set(key, { value, lastModified: Date.now() });
      };
    },
  });
}

export async function runWithFetchCache<T>(
  originalFetch: typeof fetch,
  render: () => Promise<T>,
): Promise<T> {
  const workStore = { ...createWorkStore(), incrementalCache: createFetchCache() };
  const patchedFetch = createPatchedFetcher(originalFetch, {
    workAsyncStorage,
    workUnitAsyncStorage,
  });
  vi.stubGlobal("fetch", patchedFetch);
  return run(workStore, pageStore(new Headers(), new Headers()), render);
}
