import type { Translator } from "@/i18n/translator";
import { createTranslator, IntlErrorCode } from "next-intl";
import { expect, it, vi } from "vitest";
import messages from "../../messages/en.json";

it("refuses a message without its value, in the compiler and at run time", () => {
  const onError = vi.fn();
  const t: Translator<"profile.follow"> = createTranslator({
    locale: "en",
    messages,
    namespace: "profile.follow",
    onError,
  });

  // @ts-expect-error -- the message needs a name
  t("nowFollowing");

  expect(onError).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ code: IntlErrorCode.FORMATTING_ERROR }),
  );
});
