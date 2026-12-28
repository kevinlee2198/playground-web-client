import { useFocusAfterRow } from "@/hooks/use-focus-after-row";
import { render, screen } from "@testing-library/react";
import { StrictMode } from "react";
import { expect, it } from "vitest";

function Row({ name, focused }: { name: string; focused?: boolean }) {
  return (
    <li ref={useFocusAfterRow("heading")}>
      <button autoFocus={focused}>{name}</button>
    </li>
  );
}

it("leaves the focus where it is when React runs the effects of a row again that is still there", async () => {
  render(
    <StrictMode>
      <ul>
        <Row name="Ada" focused />
        <Row name="Grace" />
      </ul>
    </StrictMode>,
  );
  await Promise.resolve();

  expect(screen.getByRole("button", { name: "Ada" })).toHaveFocus();
});
