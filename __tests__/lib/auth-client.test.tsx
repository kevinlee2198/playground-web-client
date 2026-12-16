import { act, render, screen } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  vi.stubGlobal("fetch", async () =>
    Response.json({ user: { id: "user-1" }, session: { id: "session-1" } }),
  );
});

import { useSession } from "@/lib/auth-client";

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
