import { expect, it } from "vitest";
import { AnswerCount } from "@/features/game/answers/answer-count";
import { renderWithMessages } from "../../../helpers/render-with-messages";

it.each([
  ["7 in", { count: { in: 7 } }],
  ["7 of 10 in", { count: { in: 7 }, places: 10 }],
  ["Full: 10 of 10", { count: { in: 10 }, places: 10 }],
  ["Full: 10 of 10. 2 waiting", { count: { in: 10 }, places: 10, waitingCount: 2 }],
  ["Full: 12 in, 8 places", { count: { in: 12 }, places: 8 }],
  [
    "7 of 10 in · 1 waiting · 2 can't · 4 not answered",
    { count: { in: 7, cannot: 2, notAnswered: 4 }, places: 10, waitingCount: 1 },
  ],
  ["6 in · 2 can't · 4 not answered · 7 play", { count: { in: 6, cannot: 2, notAnswered: 4 }, playing: 7 }],
])("says %s", (text, props) => {
  const { container } = renderWithMessages(<AnswerCount {...props} />);
  expect(container).toHaveTextContent(new RegExp(`^${text}$`));
});
