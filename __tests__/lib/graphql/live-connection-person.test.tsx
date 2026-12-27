import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { mockGameStats } from "../../../tests/fixtures/mock-data/game-stats";
import { createFakeSocketServer } from "../../helpers/fake-socket-server";
import { renderWithMessages } from "../../helpers/render-with-messages";

const { session, cookies } = vi.hoisted(() => ({
  session: { subject: "first", user: { name: "Someone" }, session: { id: "1" } },
  cookies: { person: "first", expiresAt: null as number | null },
}));

vi.mock("@/lib/auth-client", () => ({ useSession: () => ({ data: { ...session } }) }));
vi.mock("@/lib/graphql/live-token", () => ({
  readLiveToken: async () => ({
    token: cookies.person,
    expiresAt: cookies.expiresAt,
    subject: cookies.person,
  }),
}));
vi.mock("@/lib/who-is-here", () => ({
  announcePagePerson: () => {},
  isLeaving: () => true,
  recheck: vi.fn(),
  useUnfinishedLogout: () => null,
}));
vi.mock("@/i18n/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ refresh: () => {} }),
  Link: () => null,
}));
vi.mock("@/app/api/read/notifications/read-notifications", () => ({
  readNotifications: async () => ({ kind: "failed" }),
}));
vi.mock("@/components/notification/actions", () => ({ markNotificationsRead: vi.fn() }));
vi.mock("@/components/profile/follow-request-actions", () => ({}));
vi.mock("@/components/auth/auth-button", () => ({ default: () => null }));
vi.mock("@/components/search/navbar-search", () => ({ NavbarSearch: () => null }));
vi.mock("@/components/search/mobile-search-overlay", () => ({ MobileSearchOverlay: () => null }));

import { PagePerson } from "@/components/auth/page-person";
import { Navbar } from "@/components/playground/navbar";
import { useChatEvents } from "@/hooks/use-chat-events";
import { useGameEvents } from "@/hooks/use-game-events";
import { disposeGraphQLWsClient } from "@/lib/graphql/ws-client";

const FIRST_BELL = { of: "Bearer first", reads: ["notificationEvents"], isClosed: true };
const BELL_EVENT = { data: { notificationEvents: { unreadCount: 0, notification: null } } };
const GAME_EVENT = {
  data: { gameEvents: { __typename: "GameStatsChangedEvent", stats: mockGameStats() } },
};

let server: ReturnType<typeof createFakeSocketServer>["server"];

function connections() {
  return server.connections.map(({ authorization, queries, closedByClient }) => ({
    of: authorization,
    reads: queries.map((query) => /\b[a-z]\w*Events/.exec(query)?.[0]),
    isClosed: closedByClient !== null,
  }));
}

function Chat() {
  useChatEvents({ onStart: () => {}, onRoomEvent: () => {} });
  return null;
}

function Game() {
  const { status } = useGameEvents("42", { onGame: () => {}, onStats: () => {} });
  return <output>{status}</output>;
}

async function settle() {
  await act(() => vi.advanceTimersByTimeAsync(10));
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubEnv("NEXT_PUBLIC_API_SERVER_URL", "http://backend.test");
  const fake = createFakeSocketServer();
  server = fake.server;
  server.onSubscribe = () => {
    if (server.last().queries.at(-1)?.includes("notificationEvents")) server.next(BELL_EVENT);
  };
  vi.stubGlobal("WebSocket", fake.FakeWebSocket);
  vi.spyOn(console, "debug").mockImplementation(() => {});
  Object.assign(session, { subject: "first", session: { id: "1" } });
  Object.assign(cookies, { person: "first", expiresAt: null });
});

afterEach(() => {
  disposeGraphQLWsClient();
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("gives the bell of the next person a connection of their own", async () => {
  const { rerender } = renderWithMessages(<Navbar />);
  await settle();

  Object.assign(session, { subject: "second", session: { id: "2" } });
  cookies.person = "second";
  rerender(<Navbar />);
  await settle();

  expect(connections()).toEqual([
    FIRST_BELL,
    { of: "Bearer second", reads: ["notificationEvents"], isClosed: false },
  ]);
});

it.each([
  ["chat", Chat, "chatEvents"],
  ["game", Game, "gameEvents"],
])("gives the %s page of the next person a connection of their own while the bell is still the person's before", async (_page, Page, events) => {
  const bar = renderWithMessages(<Navbar />);
  await settle();

  cookies.person = "second";
  render(
    <PagePerson subject="second">
      <Page />
    </PagePerson>,
  );
  await settle();
  Object.assign(session, { subject: "second", session: { id: "2" } });
  bar.rerender(<Navbar />);
  await settle();

  expect(connections()).toEqual([
    FIRST_BELL,
    { of: "Bearer second", reads: [events, "notificationEvents"], isClosed: false },
  ]);
});

it("keeps the game of the person before live when the bell changes to the next person", async () => {
  const bar = renderWithMessages(<Navbar />);
  render(
    <PagePerson subject="first">
      <Game />
    </PagePerson>,
  );
  await settle();
  act(() => server.next(GAME_EVENT));
  expect(screen.getByRole("status")).toHaveTextContent("live");

  Object.assign(session, { subject: "second", session: { id: "2" } });
  cookies.person = "second";
  bar.rerender(<Navbar />);
  await settle();

  expect(screen.getByRole("status")).toHaveTextContent("live");
});

it("connects again without a token when another person has signed in meanwhile", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  renderWithMessages(<Navbar />);
  await settle();

  cookies.person = "second";
  server.last().drop();
  await act(() => vi.advanceTimersByTimeAsync(5000));

  expect(connections().map(({ of }) => of)).toEqual(["Bearer first", null]);
});

it("shows the number again when the same person has signed in again elsewhere", async () => {
  const { rerender } = renderWithMessages(<Navbar />);
  await settle();
  cookies.person = "nobody";
  server.last().drop();
  await act(() => vi.advanceTimersByTimeAsync(5000));

  cookies.person = "first";
  session.session = { id: "2" };
  server.onSubscribe = () =>
    server.next({ data: { notificationEvents: { unreadCount: 7, notification: null } } });
  rerender(<Navbar />);
  await settle();

  expect(screen.getByRole("button", { name: "Notifications, 7 new" })).toBeInTheDocument();
});

it("keeps the next person's connection until their token runs out, and then opens one more, also when the one before closed late", async () => {
  server.closesAfterMs = 1000;
  const { rerender } = renderWithMessages(<Navbar />);
  await settle();

  Object.assign(session, { subject: "second", session: { id: "2" } });
  Object.assign(cookies, { person: "second", expiresAt: Date.now() + 5 * 60_000 });
  rerender(<Navbar />);
  await settle();
  expect(connections().map(({ isClosed }) => isClosed)).toEqual([true, false]);

  await act(() => vi.advanceTimersByTimeAsync(5 * 60_000 - 1_000));
  expect(connections().map(({ isClosed }) => isClosed)).toEqual([true, false]);

  server.last().drop(4403);
  await act(() => vi.advanceTimersByTimeAsync(2_000));
  expect(connections().map(({ of }) => of)).toEqual([
    "Bearer first",
    "Bearer second",
    "Bearer second",
  ]);
});
