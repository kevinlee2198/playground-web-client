import { render, screen } from "@testing-library/react";
import { NextIntlClientProvider, useTranslations } from "next-intl";
import { expect, it, vi } from "vitest";

import type { GameStatus } from "@/graphql/enums.generated";
import { MessageFallbackProvider } from "@/i18n/message-fallback-provider";
import messages from "../../messages/en.json";

function StatusNames({ unknown }: { unknown: GameStatus }) {
  const t = useTranslations("game.status");
  return (
    <>
      <span data-testid="known">{t("IN_PROGRESS")}</span>
      <span data-testid="unknown">{t(unknown)}</span>
    </>
  );
}

it("renders nothing for a missing message in the browser, keeps the other messages and logs it", () => {
  const logged = vi.spyOn(console, "error").mockImplementation(() => {});

  render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <MessageFallbackProvider>
        <StatusNames unknown={"POSTPONED" as GameStatus} />
      </MessageFallbackProvider>
    </NextIntlClientProvider>,
  );

  expect(screen.getByTestId("known")).toHaveTextContent("Live");
  expect(screen.getByTestId("unknown")).toBeEmptyDOMElement();
  expect(logged).toHaveBeenCalledWith(
    expect.objectContaining({ code: "MISSING_MESSAGE" }),
  );
});
