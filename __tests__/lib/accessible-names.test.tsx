import { render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { useEffect, type ComponentProps, type ReactElement } from "react";
import { expect, it, vi } from "vitest";
import messages from "../../messages/en.json";
import { basketballGameCard } from "../helpers/basketball-game-card";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, ...props }: ComponentProps<"a">) => <a {...props}>{children}</a>,
  usePathname: () => "/",
}));
vi.mock("@/lib/auth-client", () => ({
  useSession: () => ({ data: { user: { name: "Me" } }, isPending: false }),
}));
vi.mock("@/components/auth/current-user", () => ({ useCurrentUser: () => null }));
vi.mock("@/components/profile/follow-request-actions", () => ({
  approveFollowRequest: vi.fn(),
  declineFollowRequest: vi.fn(),
}));

import { SettingsSidebarNav } from "@/app/[locale]/settings/settings-sidebar-nav";
import { GameCard } from "@/components/game/game-card";
import { NotificationItem } from "@/components/notification/notification-item";
import Footer from "@/components/playground/footer";
import { TabBar } from "@/components/playground/tab-bar";
import { FollowRequestsList } from "@/components/profile/follow-requests-list";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { Toaster, toast } from "@/components/ui/toast";
import { GameStatus } from "@/graphql/enums.generated";

const { common, follow, game, nav, profile } = messages;

const translated = {
  ...messages,
  common: {
    ...common,
    actions: {
      ...common.actions,
      declinePerson: "{name} ablehnen",
      close: "Schließen",
    },
  },
  follow: { ...follow, requests: { ...follow.requests, approvePerson: "{name} annehmen" } },
  game: { ...game, notYetStarted: "Am {date} beginnt das Spiel" },
  nav: { ...nav, label: "Hauptnavigation", footer: { ...nav.footer, label: "Fußzeile" } },
  profile: { ...profile, settings: "Einstellungen" },
} as unknown as typeof messages;

const alice = { id: "alice", username: "alice", displayName: "Alice" };

const requests = (
  <FollowRequestsList
    firstPage={{
      edges: [{ node: { id: "request", requester: { ...alice, profilePicture: null } } }],
      pageInfo: { hasNextPage: false, endCursor: null },
    }}
  />
);

const notification = (
  <NotificationItem
    notification={{
      __typename: "FollowRequestReceivedNotification",
      id: "notification",
      isRead: false,
      createdDate: "2026-03-11T19:00:00Z",
      requester: alice,
      followRequest: { id: "request" },
    }}
    onMarkAsRead={vi.fn()}
  />
);

const upcomingGame = <GameCard game={basketballGameCard({ gameStatus: GameStatus.SCHEDULED })} />;

function ToasterWithMessage() {
  useEffect(() => {
    toast.add({ title: "Hello" });
  }, []);
  return <Toaster />;
}

function renderTranslated(element: ReactElement) {
  render(
    <NextIntlClientProvider locale="en" messages={translated} timeZone="UTC">
      {element}
    </NextIntlClientProvider>,
  );
}

it.each<[string, ReactElement, string | RegExp]>([
  ["the button that closes a message", <ToasterWithMessage key="toast" />, "Schließen"],
  ["the tab bar", <TabBar key="tabs" signedInOnServer />, "Hauptnavigation"],
  ["the footer's links", <Footer key="footer" />, "Fußzeile"],
  ["the settings' links", <SettingsSidebarNav key="settings" />, "Einstellungen"],
  ["Approve in the follow requests", requests, "Alice annehmen"],
  ["Decline in the follow requests", requests, "Alice ablehnen"],
  ["Approve in a notification", notification, "Alice annehmen"],
  ["Decline in a notification", notification, "Alice ablehnen"],
  ["the start of an upcoming game", upcomingGame, /^Am .+ beginnt das Spiel$/],
])("takes the name of %s from the messages", async (_what, element, name) => {
  renderTranslated(element);

  expect(await screen.findByLabelText(name)).toBeInTheDocument();
});

it.each([
  ["a dialog", <Dialog key="dialog" open><DialogContent /></Dialog>],
  ["a side panel", <Sheet key="sheet" open><SheetContent /></Sheet>],
])("takes the name of the button that closes %s from the messages", (_what, element) => {
  renderTranslated(element);

  expect(screen.getByRole("button", { name: "Schließen" })).toBeInTheDocument();
});
