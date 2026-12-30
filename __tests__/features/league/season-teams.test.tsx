import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";

vi.mock("@/i18n/navigation", () => ({
  Link: (props: React.ComponentProps<"a">) => <a {...props} />,
}));

import { SeasonTeams } from "@/features/league/season-teams";

it.each([
  ["a hex code", "#d02020", "background-color:#d02020"],
  ["a name", "red", "background-color:red"],
  ["nothing", null, null],
  ["more than a color", "red;background-image:url(//example.test/a.png)", null],
  ["an address", "url(//example.test/a.png)", null],
])("takes the color of a team's mark from %s", (_what, color, style) => {
  document.body.innerHTML = renderToStaticMarkup(
    <SeasonTeams leagueId="7" teams={[{ id: "1", name: "Reds", color }]} />,
  );

  const mark = document.querySelector("li [aria-hidden]")!;
  expect(mark.getAttribute("style")).toBe(style);
});

it("leads to a team's page", () => {
  document.body.innerHTML = renderToStaticMarkup(
    <SeasonTeams leagueId="7" teams={[{ id: "9", name: "Reds", color: null }]} />,
  );

  expect(document.querySelector("a")!.getAttribute("href")).toBe("/league/7/team/9");
});
