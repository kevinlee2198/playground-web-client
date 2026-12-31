import { expect, type Page } from "@playwright/test";
import type { NextFixture } from "next/experimental/testmode/playwright";
import { MyAccountDocument } from "@/components/auth/my-account.generated";
import { OpenAccountDocument } from "@/components/auth/open-account.generated";
import { AccountState } from "@/graphql/enums.generated";
import { answer } from "./graphql-mock";

export function answerAccountState(next: NextFixture, state: () => AccountState) {
  next.onFetch(answer(MyAccountDocument, () => ({ data: { myAccount: { state: state() } } })));
}

export function letTheAnswerDecide(next: NextFixture, stateAfter: AccountState) {
  const sent: string[] = [];
  answerAccountState(next, () => (sent.length ? stateAfter : AccountState.NEEDS_BIRTH_DATE));
  next.onFetch(
    answer(OpenAccountDocument, ({ input }) => {
      sent.push(input.birthDate);
      return {
        data: {
          openAccount: {
            __typename: "OpenAccountResponse" as const,
            account: { state: stateAfter },
          },
        },
      };
    }),
  );
  return sent;
}

export async function enterBirthDate(page: Page, month: string, day: string, year: string) {
  const option = page.getByRole("option", { name: month });
  await expect(async () => {
    await page.getByRole("combobox", { name: "Month" }).click();
    await expect(option).toBeVisible({ timeout: 1000 });
  }).toPass();
  await option.click();
  await page.getByRole("textbox", { name: "Day" }).fill(day);
  await page.getByRole("textbox", { name: "Year" }).fill(year);
}
