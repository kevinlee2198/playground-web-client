import { type AnyFieldApi, useForm } from "@tanstack/react-form";
import { fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { useEffect, type ComponentProps, type ReactElement } from "react";
import { expect, it, vi } from "vitest";
import messages from "../../messages/en.json";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, ...props }: ComponentProps<"a">) => <a {...props}>{children}</a>,
  usePathname: () => "/",
}));
vi.mock("@/lib/auth-client", () => ({
  useSession: () => ({ data: { user: { name: "Me" } }, isPending: false }),
}));
vi.mock("@/components/auth/current-user", () => ({
  useCurrentUser: () => null,
  useHasNoAccount: () => false,
}));
vi.mock("@/features/chat/use-unread-chats", () => ({ useUnreadChats: () => 0 }));
vi.mock("@/features/people/actions", () => ({
  approveFollowRequest: vi.fn(),
  declineFollowRequest: vi.fn(),
}));

import { SettingsSidebarNav } from "@/features/settings/settings-sidebar-nav";
import { NotificationItem } from "@/features/notifications/notification-item";
import Footer from "@/features/navigation/footer";
import { TabBar } from "@/features/navigation/tab-bar";
import { FollowRequestsList } from "@/features/people/follow-requests-list";
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog";
import {
  FormComboboxField,
  FormDateTimeField,
  FormSelectField,
  FormTextField,
} from "@/components/ui/form-field";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { Toaster, toast } from "@/components/ui/toast";

const { common, follow, nav, profile } = messages;

const translated = {
  ...messages,
  common: {
    ...common,
    actions: {
      ...common.actions,
      declinePerson: "{name} ablehnen",
      close: "Schließen",
    },
    labels: { ...common.labels, required: "(Pflichtfeld)", noResults: "Nichts gefunden." },
  },
  follow: { ...follow, requests: { ...follow.requests, approvePerson: "{name} annehmen" } },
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
    isNew
    readAgain={vi.fn()}
  />
);

function ToasterWithMessage() {
  useEffect(() => {
    toast.add({ title: "Hello" });
  }, []);
  return <Toaster />;
}

function OneFieldForm({ renderField }: { renderField: (field: AnyFieldApi) => ReactElement }) {
  const form = useForm({ defaultValues: { sport: "2026-12-16T19:13" } });
  return <form.Field name="sport">{renderField}</form.Field>;
}

function renderTranslated(element: ReactElement) {
  render(
    <NextIntlClientProvider locale="en" messages={translated} timeZone="UTC">
      {element}
    </NextIntlClientProvider>,
  );
}

it.each<[string, ReactElement, string]>([
  ["the button that closes a message", <ToasterWithMessage key="toast" />, "Schließen"],
  ["the tab bar", <TabBar key="tabs" signedInOnServer />, "Hauptnavigation"],
  ["the footer's links", <Footer key="footer" />, "Fußzeile"],
  ["the settings' links", <SettingsSidebarNav key="settings" />, "Einstellungen"],
  ["Approve in the follow requests", requests, "Alice annehmen"],
  ["Decline in the follow requests", requests, "Alice ablehnen"],
  ["Approve in a notification", notification, "Alice annehmen"],
  ["Decline in a notification", notification, "Alice ablehnen"],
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

it("takes the text of a dialog footer's Close from the messages", () => {
  renderTranslated(
    <Dialog open>
      <DialogContent showCloseButton={false}>
        <DialogFooter showCloseButton />
      </DialogContent>
    </Dialog>,
  );

  expect(screen.getByRole("button", { name: "Schließen" })).toBeInTheDocument();
});

const sports = [{ value: "TENNIS", label: "Tennis" }];

it.each<[string, (field: AnyFieldApi) => ReactElement]>([
  ["text", (field) => <FormTextField field={field} label="Sport" required />],
  ["select", (field) => <FormSelectField field={field} label="Sport" options={sports} required />],
  ["search", (field) => <FormComboboxField field={field} label="Sport" options={sports} required />],
  [
    "date",
    (field) => <FormDateTimeField field={field} label="Sport" timeLabel="Time" required />,
  ],
])("takes the word for a required %s field from the messages", (_what, renderField) => {
  renderTranslated(<OneFieldForm renderField={renderField} />);

  expect(screen.getByLabelText(/^Sport\*? ?\(Pflichtfeld\)$/)).toBeInTheDocument();
});

it("takes the sentence of a search field that finds nothing from the messages", async () => {
  renderTranslated(
    <OneFieldForm
      renderField={(field) => <FormComboboxField field={field} label="Sport" options={sports} />}
    />,
  );

  fireEvent.input(screen.getByRole("combobox"), {
    target: { value: "zzz" },
    inputType: "insertText",
  });

  expect(await screen.findByText("Nichts gefunden.")).toBeInTheDocument();
});
