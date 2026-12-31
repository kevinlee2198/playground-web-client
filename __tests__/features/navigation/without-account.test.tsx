import { act, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createFakeSocketServer } from "../../helpers/fake-socket-server";
import { WithMessages } from "../../helpers/render-with-messages";

const { answer, session, readCurrentUser, readDecidesReports } = vi.hoisted(() => ({
  answer: { isPending: true },
  session: {
    subject: "ann",
    user: { id: "ann", name: "Ann Lee", email: "" },
    session: { id: "1" },
  },
  readCurrentUser: vi.fn(),
  readDecidesReports: vi.fn(async () => ({ kind: "failed" })),
}));

vi.mock("@/lib/auth-client", () => ({
  $store: { notify: vi.fn() },
  signInWithKeycloak: vi.fn(),
  useSession: () => ({ data: answer.isPending ? null : session, isPending: answer.isPending }),
}));
vi.mock("@/lib/graphql/live-token", () => ({
  readLiveToken: async () => ({ token: "ann", expiresAt: null, subject: "ann" }),
}));
vi.mock("@/i18n/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ refresh: vi.fn() }),
  Link: ({
    onNavigate: _onNavigate,
    ...props
  }: React.ComponentProps<"a"> & { onNavigate?: () => void }) => <a {...props} />,
}));
vi.mock("@/components/auth/open-account", () => ({ openAccount: vi.fn() }));
vi.mock("@/components/auth/reads/read-current-user", () => ({ readCurrentUser }));
vi.mock("@/features/report/reads/read-decides-reports", () => ({ readDecidesReports }));
vi.mock("@/features/notifications/reads/read-notifications", () => ({ readNotifications: vi.fn() }));
vi.mock("@/features/notifications/actions", () => ({ markNotificationsRead: vi.fn() }));
vi.mock("@/features/people/actions", () => ({}));
vi.mock("@/features/search/navbar-search", () => ({ NavbarSearch: () => null }));
vi.mock("@/features/search/mobile-search-overlay", () => ({ MobileSearchOverlay: () => null }));

import { AccountGate } from "@/components/auth/account-gate";
import { CurrentUserProvider } from "@/components/auth/current-user";
import { Navbar } from "@/features/navigation/navbar";
import { NewGameFab } from "@/features/navigation/new-game-fab";
import { ScrollDirectionProvider } from "@/features/navigation/scroll-direction-provider";
import { TabBar } from "@/features/navigation/tab-bar";
import { AccountState } from "@/graphql/enums.generated";
import { disposeGraphQLWsClient } from "@/lib/graphql/ws-client";
import { mockCurrentUser } from "../../../tests/fixtures/mock-data/me";

const WITHOUT_ACCOUNT = { kind: "loaded", data: null };
const WITH_ACCOUNT = { kind: "loaded", data: mockCurrentUser() };

const question = <AccountGate state={AccountState.NEEDS_BIRTH_DATE} />;
const help = <h1>About</h1>;
const games = <h1>Games</h1>;

let server: ReturnType<typeof createFakeSocketServer>["server"];
let view: ReturnType<typeof render>;

function app(page: ReactNode) {
  return (
    <WithMessages>
      <ScrollDirectionProvider>
        <CurrentUserProvider>
          <Navbar />
          <TabBar signedInOnServer />
          <main id="main-content">{page}</main>
          <NewGameFab />
        </CurrentUserProvider>
      </ScrollDirectionProvider>
    </WithMessages>
  );
}

const settle = () => act(() => vi.advanceTimersByTimeAsync(10));

async function goTo(page: ReactNode) {
  view.rerender(app(page));
  await settle();
}

async function open(page: ReactNode) {
  answer.isPending = true;
  view = render(app(page));
  await settle();
  answer.isPending = false;
  await goTo(page);
}

const accountMenu = () => screen.getByRole("button", { name: "Account menu" });

async function menuEntries() {
  await act(async () => fireEvent.click(accountMenu()));
  return screen.getAllByRole("menuitem").map(({ textContent }) => textContent);
}

function personalThings() {
  return [
    ...screen.queryAllByRole("navigation", { name: "Main navigation" }),
    ...screen.queryAllByRole("button", { name: "Notifications" }),
    ...screen.queryAllByRole("link", { name: "Create Game" }),
    ...screen.queryAllByRole("link", { name: "New Game" }),
  ];
}

const openConnections = () => server.connections.filter(({ closedByClient }) => closedByClient === null);

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubEnv("NEXT_PUBLIC_API_SERVER_URL", "http://backend.test");
  const fake = createFakeSocketServer();
  server = fake.server;
  vi.stubGlobal("WebSocket", fake.FakeWebSocket);
  vi.spyOn(console, "debug").mockImplementation(() => {});
  readDecidesReports.mockClear();
  readCurrentUser.mockReset();
  readCurrentUser.mockResolvedValue(WITHOUT_ACCOUNT);
});

afterEach(() => {
  view.unmount();
  disposeGraphQLWsClient();
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("beside the question there is only Sign Out, and nothing is live", async () => {
  await open(question);

  expect(personalThings()).toEqual([]);
  expect(await menuEntries()).toEqual(["Sign Out"]);
  expect(readDecidesReports).not.toHaveBeenCalled();
  expect(server.connections).toEqual([]);
});

it("on a page that does not ask there is only Sign Out too, and nothing stays live", async () => {
  await open(help);

  expect(personalThings()).toEqual([]);
  expect(await menuEntries()).toEqual(["Sign Out"]);
  expect(openConnections()).toEqual([]);
});

it("once the page comes, the bar reads who is here and a new connection opens", async () => {
  readCurrentUser.mockResolvedValueOnce({ kind: "failed" });
  await open(help);
  const [asVisitor] = openConnections();
  await goTo(question);
  expect(openConnections()).toEqual([]);

  readCurrentUser.mockResolvedValue(WITH_ACCOUNT);
  await goTo(games);

  expect(personalThings()).toHaveLength(4);
  expect(await menuEntries()).toEqual(["View Profile", "Settings", "Sign Out"]);
  expect(openConnections()).toHaveLength(1);
  expect(openConnections()).not.toContain(asVisitor);
});
