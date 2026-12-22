import { createTranslator } from "next-intl";
import { expect, it, vi } from "vitest";

vi.mock("next-intl/server", () => ({
  getRequestConfig: (createConfig: unknown) => createConfig,
}));

import type { GameStatus } from "@/graphql/enums.generated";
import getConfig from "@/i18n/request";
import messages from "../../messages/en.json";

it("logs a missing message on the server and renders nothing for it", async () => {
  const logged = vi.spyOn(console, "error").mockImplementation(() => {});
  const { getMessageFallback } = await getConfig({
    requestLocale: Promise.resolve("en"),
  });
  const t = createTranslator({ locale: "en", messages, getMessageFallback });

  expect(t(`game.status.${"POSTPONED" as GameStatus}`)).toBe("");
  expect(logged).toHaveBeenCalledWith(expect.objectContaining({ code: "MISSING_MESSAGE" }));
});
