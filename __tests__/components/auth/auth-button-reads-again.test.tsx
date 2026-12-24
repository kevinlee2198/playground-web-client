import { act, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";

const { fetchMock } = vi.hoisted(() => {
  const fetchMock = vi.fn<() => Promise<Response>>();
  vi.stubGlobal("fetch", fetchMock);
  return { fetchMock };
});

vi.mock("@/app/api/read/current-user/read-current-user", () => ({ readCurrentUser: vi.fn() }));
vi.mock("@/components/playground/user-avatar-menu", () => ({ UserAvatarMenu: () => null }));

import AuthButton from "@/components/auth/auth-button";
import { CurrentUserProvider } from "@/components/auth/current-user";
import { PagePerson } from "@/components/auth/page-person";
import { useSession } from "@/lib/auth-client";
import { renderWithMessages } from "../../helpers/render-with-messages";

const nobody = () => Response.json(null);

function IsPending() {
  return <p data-testid="pending">{String(useSession().isPending)}</p>;
}

it("A's page, nobody here: `focus` leaves the Sign In button in place, the same element", async () => {
  fetchMock.mockImplementation(async () => nobody());
  renderWithMessages(
    <CurrentUserProvider>
      <AuthButton />
      <IsPending />
      <PagePerson subject="a">the page</PagePerson>
    </CurrentUserProvider>,
  );
  const signIn = await screen.findByRole("button", { name: "Sign In" });
  signIn.focus();
  const answer = Promise.withResolvers<Response>();
  fetchMock.mockReturnValue(answer.promise);

  act(() => {
    window.dispatchEvent(new Event("focus"));
  });

  await vi.waitFor(() => expect(screen.getByTestId("pending")).toHaveTextContent("true"));
  expect(screen.getByRole("button", { name: "Sign In" })).toBe(signIn);
  expect(signIn).toHaveFocus();

  await act(async () => answer.resolve(nobody()));
  await vi.waitFor(() => expect(screen.getByTestId("pending")).toHaveTextContent("false"));
  expect(screen.getByRole("button", { name: "Sign In" })).toBe(signIn);
});
