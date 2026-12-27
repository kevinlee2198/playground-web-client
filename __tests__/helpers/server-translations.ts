import { createFormatter, createTranslator } from "next-intl";
import { getMessageFallback } from "@/i18n/message-fallback";
import messages from "../../messages/en.json";

export async function getLocale() {
  return "en";
}

export async function getTranslations(namespace?: never) {
  return createTranslator({ locale: "en", messages, namespace, getMessageFallback, onError: () => {} });
}

export async function getFormatter() {
  return createFormatter({ locale: "en" });
}
