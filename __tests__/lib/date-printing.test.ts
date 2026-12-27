// @vitest-environment node
import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";
import en from "../../messages/en.json";
import { messageEntries } from "../helpers/message-entries";

const eslint = new ESLint();

async function refusals(code: string, filePath = "src/components/game/example.tsx") {
  const [{ messages }] = await eslint.lintText(code, { filePath });
  return messages.filter(({ severity }) => severity === 2).map(({ message }) => message);
}

describe("a date is printed in one of two ways", { timeout: 60_000 }, () => {
  it.each([
    "format.dateTime(date);",
    'format["dateTime"](date);',
    "const { dateTime } = format; dateTime(date);",
    "format.dateTimeRange(start, end);",
    'new Intl.DateTimeFormat("en").format(date);',
    "date.toLocaleDateString();",
    "date.toLocaleTimeString();",
    "date.toLocaleString();",
    "date.toDateString();",
    "date.toTimeString();",
    'import { format } from "date-fns"; format(date, "PPP");',
    'import { format } from "date-fns/format"; format(date, "PPP");',
  ])("ESLint refuses %s and names the right tools", async (code) => {
    const messages = await refusals(code);

    expect(messages).toHaveLength(1);
    expect(messages[0]).toMatch(/<GameTime>.*formatGameDate.*useFormatForViewer.*format\.number/);
  });

  it.each([
    "src/app/[locale]/chat/actions.ts",
    "src/components/chat/conversation-view.tsx",
    "src/lib/auth-client.ts",
    "src/lib/graphql/subscribe-live.ts",
    "src/lib/graphql/subscribe.ts",
    "src/lib/upload-file.ts",
  ])("also in %s, which has exceptions of its own", async (filePath) => {
    expect(await refusals("format.dateTime(date);", filePath)).toHaveLength(1);
    expect(await refusals('import { format } from "date-fns"; format();', filePath)).toHaveLength(1);
  });

  it("allows a relative time and a number", async () => {
    expect(await refusals("format.relativeTime(date, now); format.number(count);")).toEqual([]);
  });

  it("keeps the other rules in the files that may print", async () => {
    const mayPrint = "src/lib/game-date.ts";
    expect(await refusals("format.dateTime(date);", mayPrint)).toEqual([]);
    expect(await refusals("auth.api.getSession();", mayPrint)).toHaveLength(1);
    expect(
      await refusals('import { uploadToS3 } from "@/lib/s3-upload"; uploadToS3();', mayPrint),
    ).toHaveLength(1);
  });

  it("no text prints a date by itself, except the footer's year", () => {
    const printing = messageEntries(en).filter(({ text }) => /\{\s*\w+\s*,\s*(date|time)\b/.test(text));
    expect(printing.map(({ key }) => key)).toEqual(["nav.footer.allRightsReserved"]);
  });
});
