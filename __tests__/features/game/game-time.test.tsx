import { act, screen } from "@testing-library/react";
import { hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { GameTime } from "@/components/game/game-time";
import { GameStatus } from "@/graphql/enums.generated";
import { basketballGameCard } from "../../helpers/basketball-game-card";
import { renderWithMessages, WithMessages } from "../../helpers/render-with-messages";

const planned = basketballGameCard({
  gameStatus: GameStatus.SCHEDULED,
  startDate: "2026-07-04T23:00:00Z",
  localStart: "2026-07-04T19:00",
});

function shownIn(viewerTimeZone: string, game = planned) {
  vi.stubEnv("TZ", viewerTimeZone);
  const { container } = renderWithMessages(<GameTime game={game} style="short" />);
  return container.textContent?.replace(/\s+/g, " ");
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("GameTime", () => {
  it.each([
    ["America/Los_Angeles", "Jul 4 · 7:00 PM, 4:00 PM your time"],
    ["Asia/Tokyo", "Jul 4 · 7:00 PM, Jul 5, 8:00 AM your time"],
    ["America/Toronto", "Jul 4 · 7:00 PM"],
  ])("shows a planned game to a reader in %s as %s", (viewerTimeZone, expected) => {
    expect(shownIn(viewerTimeZone)).toBe(expected);
  });

  it.each([
    GameStatus.IN_PROGRESS,
    GameStatus.COMPLETE,
    GameStatus.FINALIZED,
    GameStatus.CANCELLED,
    GameStatus.FORFEITED,
  ])("leaves the reader's own time out of a %s game", (gameStatus) => {
    expect(shownIn("America/Los_Angeles", { ...planned, gameStatus })).toBe("Jul 4 · 7:00 PM");
  });

  describe("drawn on the server and taken over by the browser", () => {
    let root: Root;

    async function takeOver(serverHtml: string) {
      const container = document.createElement("div");
      container.innerHTML = serverHtml;
      document.body.append(container);
      const reported = vi.fn();
      vi.spyOn(console, "error").mockImplementation(reported);
      await act(async () => {
        root = hydrateRoot(container, page, { onRecoverableError: reported });
      });
      return reported;
    }

    const page = (
      <WithMessages>
        <GameTime game={planned} style="hero" />
      </WithMessages>
    );

    afterEach(() => {
      act(() => root.unmount());
      document.body.replaceChildren();
      vi.restoreAllMocks();
    });

    it("adds the reader's own time only in the browser, and React reports nothing", async () => {
      vi.stubEnv("TZ", "America/Los_Angeles");
      const serverHtml = renderToString(page);
      expect(serverHtml).toContain("EDT");
      expect(serverHtml).not.toContain("your time");

      const reported = await takeOver(serverHtml);

      expect(screen.getByText(/^4:00\sPM your time$/)).toBeInTheDocument();
      expect(reported).not.toHaveBeenCalled();
    });

    it("keeps the server's text when the browser would name the zone in another way", async () => {
      const reported = await takeOver(renderToString(page).replace("EDT", "GMT-4"));

      expect(document.querySelector("time")).toHaveTextContent(/7:00\sPM GMT-4$/);
      expect(reported).not.toHaveBeenCalled();
    });
  });
});
