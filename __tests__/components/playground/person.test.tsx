import { screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { mockUserRef } from "../../../tests/fixtures/mock-data/games";
import { renderWithMessages } from "../../helpers/render-with-messages";

vi.mock("@/i18n/navigation", () => ({
  Link: (props: React.ComponentProps<"a">) => <a {...props} />,
}));

import { Person } from "@/components/playground/person";

it("links an account by its name", () => {
  renderWithMessages(<Person person={{ name: "Alice", user: mockUserRef("1", "Alice") }} />);

  expect(screen.getByRole("link", { name: "Alice" })).toHaveAttribute("href", "/user/alice");
});

it.each([
  ["Gus", "a guest by the name", "Gus"],
  [null, "somebody without a name as Athlete", "Athlete"],
])("shows %s, %s, with a plain picture and no link", (name, _what, shown) => {
  const { container } = renderWithMessages(<Person person={{ name, user: null }} />);

  expect(container).toHaveTextContent(new RegExp(`^${shown}$`));
  expect(screen.queryByRole("link")).toBeNull();
  expect(container.querySelector('[data-slot="avatar"][aria-hidden="true"] svg')).not.toBeNull();
});
