import { act, render, screen } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const { fetchMock } = vi.hoisted(() => {
  const fetchMock = vi.fn(async () =>
    Response.json({ user: { id: "user-1" }, session: { id: "session-1" } }),
  );
  vi.stubGlobal("fetch", fetchMock);
  return { fetchMock };
});

import { signInWithKeycloak, useSession } from "@/lib/auth-client";

function SessionStatus() {
  const { data, isPending } = useSession();
  if (isPending) return <p>loading</p>;
  return data?.user ? <nav>signed in</nav> : <p>signed out</p>;
}

function NewGameLink() {
  const { data } = useSession();
  return data?.user ? <a href="/game">signed in</a> : <p>loading</p>;
}

describe("useSession", () => {
  it.each([
    ["a reader of isPending", SessionStatus],
    ["a reader of data alone", NewGameLink],
  ])("hydrates %s with the server's HTML when the session arrived first", async (_, Reader) => {
    const serverHtml = renderToString(<Reader />);
    expect(serverHtml).toBe("<p>loading</p>");

    render(<Reader />);
    await screen.findByText("signed in");

    const container = document.createElement("div");
    container.innerHTML = serverHtml;
    const onRecoverableError = vi.fn();
    const root = await act(async () =>
      hydrateRoot(container, <Reader />, { onRecoverableError }),
    );

    expect(onRecoverableError).not.toHaveBeenCalled();
    expect(container.textContent).toBe("signed in");
    act(() => root.unmount());
  });
});

describe("signInWithKeycloak", () => {
  it("starts the Keycloak sign-in and asks to come back to the current page", async () => {
    window.history.pushState({}, "", "/en/games?tab=mine");

    await signInWithKeycloak();

    const [url, init] = fetchMock.mock.calls.at(-1) as unknown as [string | URL, RequestInit];
    expect(String(url)).toMatch(/\/api\/auth\/sign-in\/social$/);
    expect(JSON.parse(String(init.body))).toEqual({
      provider: "keycloak",
      callbackURL: window.location.href,
    });
    expect(window.location.href).toMatch(/\/en\/games\?tab=mine$/);
  });
});
