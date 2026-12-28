import { render, type RenderResult } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ReactElement, ReactNode } from "react";
import { getMessageFallback } from "@/i18n/message-fallback";
import messages from "../../messages/en.json";

export function WithMessages({
  texts = messages,
  children,
}: {
  texts?: typeof messages;
  children: ReactNode;
}) {
  return (
    <NextIntlClientProvider
      locale="en"
      messages={texts}
      timeZone="UTC"
      getMessageFallback={getMessageFallback}
    >
      {children}
    </NextIntlClientProvider>
  );
}

export function renderWithMessages(ui: ReactElement, texts = messages): RenderResult {
  return render(ui, {
    wrapper: ({ children }) => <WithMessages texts={texts}>{children}</WithMessages>,
  });
}
