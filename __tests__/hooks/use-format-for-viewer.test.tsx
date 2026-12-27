import { render } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { useFormatForViewer } from "@/hooks/use-format-for-viewer";
import { WithMessages } from "../helpers/render-with-messages";

function Day() {
  const formatForViewer = useFormatForViewer();
  return formatForViewer(new Date("2026-07-04T02:00:00Z"), { month: "long", day: "numeric" });
}

const page = (
  <WithMessages>
    <Day />
  </WithMessages>
);

afterEach(() => {
  vi.unstubAllEnvs();
});

it("prints a moment in the reader's zone, and nothing on the server", () => {
  vi.stubEnv("TZ", "America/New_York");
  expect(renderToString(page)).toBe("");
  expect(render(page).container).toHaveTextContent(/^July 3$/);
});
