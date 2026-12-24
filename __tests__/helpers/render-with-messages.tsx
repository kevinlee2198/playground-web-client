import { render, type RenderResult } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ReactElement, ReactNode } from "react";
import { getMessageFallback } from "@/i18n/message-fallback";
import messages from "../../messages/en.json";

export function WithMessages({ children }: { children: ReactNode }) {
  return (
    <NextIntlClientProvider
      locale="en"
      messages={messages}
      timeZone="UTC"
      getMessageFallback={getMessageFallback}
    >
      {children}
    </NextIntlClientProvider>
  );
}

export function renderWithMessages(ui: ReactElement): RenderResult {
  return render(ui, { wrapper: WithMessages });
}
