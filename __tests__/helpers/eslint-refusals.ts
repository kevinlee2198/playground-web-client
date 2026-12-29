import { ESLint } from "eslint";

const eslint = new ESLint();

export async function refusals(code: string, filePath = "src/features/game/example.tsx") {
  const [{ messages }] = await eslint.lintText(code, { filePath });
  return messages.filter(({ severity }) => severity === 2).map(({ message }) => message);
}
