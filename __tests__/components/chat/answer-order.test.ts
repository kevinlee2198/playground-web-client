import { createAnswerOrder } from "@/components/chat/answer-order";
import { expect, it } from "vitest";

it("drops an answer once a read that started later has been written", () => {
  const order = createAnswerOrder<string>();
  const first = order.start();
  const second = order.start();

  expect(second.settle("second")).toBe("second");
  expect(first.isOutdated()).toBe(true);
  expect(first.settle("first")).toBeUndefined();
});

it("accepts an earlier answer while the later read has not been written", () => {
  const order = createAnswerOrder<string>();
  const first = order.start();
  order.start();

  expect(first.settle("first")).toBe("first");
});

it("puts the changes made since a read started on its answer, in order", () => {
  const order = createAnswerOrder<string>();
  order.recordChange((answer) => `${answer} before`);
  const read = order.start();
  order.recordChange((answer) => `${answer} one`);
  order.recordChange((answer) => `${answer} two`);

  expect(read.settle("read")).toBe("read one two");
});

it("keeps no more changes for a read that has ended", () => {
  const order = createAnswerOrder<string>();
  const ended = order.start();
  const running = order.start();
  ended.end();
  order.recordChange((answer) => `${answer} changed`);

  expect(ended.settle("ended")).toBe("ended");
  expect(running.settle("running")).toBe("running changed");
});
