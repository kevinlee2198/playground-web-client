import { screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { renderWithMessages } from "../helpers/render-with-messages";

vi.mock("next-intl/server", () => import("../helpers/server-translations"));

import FaqPage from "@/app/[locale]/resource/frequently-asked-questions/page";
import { SportType } from "@/graphql/enums.generated";
import messages from "../../messages/en.json";

it("names every sport in the answer about the sports", async () => {
  renderWithMessages(<>{await FaqPage()}</>);

  const names = Object.values(SportType).map((sport) => messages.sports[sport]);
  const sentence = `${names.slice(0, -1).join(", ")}, and ${names.at(-1)} so far.`;
  expect(screen.getByText(sentence, { exact: false })).toBeInTheDocument();
});
