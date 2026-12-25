import { render, screen } from "@testing-library/react";
import { Fragment, StrictMode } from "react";
import { renderToString } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { LoadMore } from "@/components/playground/load-more";
import { WithMessages } from "../../helpers/render-with-messages";

it.each([
  { mode: "production", Mode: Fragment },
  { mode: "Strict Mode", Mode: StrictMode },
])("keeps the focus of a person who was on it before the page came alive, in $mode", ({ Mode }) => {
  const list = (
    <Mode>
      <WithMessages>
        <p id="last">Last entry</p>
        <LoadMore
          headingId="last"
          onLoadMore={vi.fn()}
          isLoading={false}
          failure={null}
          className=""
        />
      </WithMessages>
    </Mode>
  );
  const container = document.createElement("div");
  document.body.append(container);
  container.innerHTML = renderToString(list);
  const button = screen.getByRole("button", { name: "Load More" });
  button.focus();

  render(list, { container, hydrate: true });

  expect(button).toHaveFocus();
});
