// @vitest-environment node
import { expect, it } from "vitest";
import messages from "../../messages/en.json";
import { messageEntries } from "../helpers/message-entries";

const PENDING_PREFIX = "common.pending.";

it("has no text with three dots", () => {
  expect(
    messageEntries(messages)
      .filter(({ text }) => text.includes("..."))
      .map(({ key, text }) => `"${text}": ${key}`),
    "messages/en.json has texts with three dots: write the single character …",
  ).toEqual([]);
});

it("ends every busy state in one ellipsis", () => {
  expect(
    messageEntries(messages)
      .filter(({ key, text }) => key.startsWith(PENDING_PREFIX) && !/[^.…]…$/.test(text))
      .map(({ key, text }) => `"${text}": ${key}`),
    "these busy states must end in the single character …",
  ).toEqual([]);
});
