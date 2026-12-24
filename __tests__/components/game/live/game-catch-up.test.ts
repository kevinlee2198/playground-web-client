import { createCatchUps } from "@/components/game/live/game-catch-up";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const fetchMock = vi.fn();
const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);

function answerOf(game: string, stats: object = { BASKETBALL: [] }) {
  return { game, stats };
}

function pendingAnswer() {
  const answer = Promise.withResolvers<Response>();
  fetchMock.mockReturnValueOnce(answer.promise);
  return (name: string) => answer.resolve(Response.json(answerOf(name)));
}

function catchUps(onCaughtUp = vi.fn(() => true)) {
  const onState = vi.fn();
  const onReadStart = vi.fn(() => onCaughtUp);
  const { request, requestAfterStart, stop } = createCatchUps("a/b", { onReadStart, onState });
  return {
    request,
    requestAfterStart,
    stop,
    onReadStart,
    onCaughtUp,
    states: () => onState.mock.calls.map(([state]) => state),
  };
}

const failed = async () => new Response(null, { status: 502 });
const answered = async () => Response.json(answerOf("game"));
const unanswered = (_url: string, { signal }: { signal: AbortSignal }) =>
  new Promise((_resolve, reject) =>
    signal.addEventListener("abort", () => reject(signal.reason)),
  );

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(Math, "random").mockReturnValue(0.5);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  fetchMock.mockReset();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("reads at once the first time, and after a random part of two seconds from then on", async () => {
  fetchMock.mockImplementation(answered);
  const { request, onCaughtUp } = catchUps();

  request();
  expect(fetchMock).toHaveBeenCalledExactlyOnceWith("/api/games/a%2Fb/live", expect.anything());
  await pass(0);
  expect(onCaughtUp).toHaveBeenCalledWith(answerOf("game"));

  request();
  await pass(999);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  await pass(1);
  expect(fetchMock).toHaveBeenCalledTimes(2);
});

it("tells the start of every read, repeats included, and gives an answer to what its own start returned", async () => {
  fetchMock.mockImplementationOnce(failed);
  const answerSecond = pendingAnswer();
  const { request, onReadStart, onCaughtUp } = catchUps();
  const onSecondCaughtUp = vi.fn(() => true);
  onReadStart.mockReturnValueOnce(onCaughtUp).mockReturnValueOnce(onSecondCaughtUp);

  request();
  expect(onReadStart).toHaveBeenCalledTimes(1);
  await pass(1249);
  expect(onReadStart).toHaveBeenCalledTimes(1);
  await pass(1);
  expect(onReadStart).toHaveBeenCalledTimes(2);
  expect(onSecondCaughtUp).not.toHaveBeenCalled();

  answerSecond("game");
  await pass(0);
  expect(onSecondCaughtUp).toHaveBeenCalledExactlyOnceWith(answerOf("game"));
  expect(onCaughtUp).not.toHaveBeenCalled();
});

it("reads once for requests that come while a read is waiting to start", async () => {
  fetchMock.mockImplementation(answered);
  const { request } = catchUps();
  request();
  request();
  request();
  await pass(5000);
  expect(fetchMock).toHaveBeenCalledTimes(2);

  request();
  await pass(5000);
  expect(fetchMock).toHaveBeenCalledTimes(3);
});

it("remembers requests that come while a read is on its way, and reads once more after it", async () => {
  const answerFirst = pendingAnswer();
  fetchMock.mockImplementation(answered);
  const { request, onCaughtUp, states } = catchUps();
  request();
  request();
  await pass(5000);
  request();
  expect(fetchMock).toHaveBeenCalledTimes(1);

  answerFirst("older");
  await pass(999);
  expect(onCaughtUp.mock.calls).toEqual([[answerOf("older")]]);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(states()).toEqual([]);

  await pass(60_000);
  expect(onCaughtUp).toHaveBeenLastCalledWith(answerOf("game"));
  expect(fetchMock).toHaveBeenCalledTimes(2);
  expect(states()).toEqual(["current"]);
});

it("does not wait after a start for the read before it, whose answer can no longer arrive", async () => {
  const answerFirst = pendingAnswer();
  fetchMock.mockImplementation(answered);
  const { requestAfterStart, onCaughtUp, states } = catchUps();
  requestAfterStart();

  requestAfterStart();
  expect(fetchMock.mock.calls[0][1].signal.aborted).toBe(true);
  await pass(999);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  await pass(1);
  answerFirst("older");
  await pass(60_000);

  expect(onCaughtUp.mock.calls).toEqual([[answerOf("game")]]);
  expect(fetchMock).toHaveBeenCalledTimes(2);
  expect(states()).toEqual(["current"]);
});

it("stays failing when the read after a start fails, although the read before it is answered late", async () => {
  const answerFirst = pendingAnswer();
  fetchMock.mockImplementationOnce(failed).mockImplementation(answered);
  const { requestAfterStart, onCaughtUp, states } = catchUps();
  requestAfterStart();
  requestAfterStart();
  await pass(1000);

  answerFirst("older");
  await pass(1249);
  expect(onCaughtUp).not.toHaveBeenCalled();
  expect(states()).toEqual(["failing"]);

  await pass(1);
  expect(states()).toEqual(["failing", "current"]);
});

it("stays failing, and keeps the wait it has reached, when an answer is older than the last request", async () => {
  fetchMock.mockImplementationOnce(failed).mockImplementationOnce(failed);
  const answerThird = pendingAnswer();
  fetchMock.mockImplementationOnce(failed).mockImplementation(answered);
  const { request, onCaughtUp, states } = catchUps();
  request();
  await pass(1250 + 2500);
  expect(fetchMock).toHaveBeenCalledTimes(3);

  request();
  answerThird("older");
  await pass(1000);
  expect(onCaughtUp).toHaveBeenCalledTimes(1);
  expect(fetchMock).toHaveBeenCalledTimes(4);
  expect(states()).toEqual(["failing", "failing", "failing"]);

  await pass(4999);
  expect(fetchMock).toHaveBeenCalledTimes(4);
  await pass(1);
  expect(states().at(-1)).toBe("current");
});

it("reads no more often while reads fail, however many requests come", async () => {
  const reads = async (betweenRequests: number | null) => {
    fetchMock.mockClear();
    fetchMock.mockImplementation(async () => {
      await new Promise((resolve) => setTimeout(resolve, 500));
      return failed();
    });
    const { request, stop } = catchUps();
    request();
    if (betweenRequests) setInterval(request, betweenRequests);
    await pass(10 * 60_000);
    stop();
    return fetchMock.mock.calls.length;
  };

  const alone = await reads(null);

  expect(await reads(100)).toBe(alone);
  expect(alone).toBeLessThan(25);
});

it("gives a read ten seconds, and then counts it as failed", async () => {
  fetchMock.mockImplementationOnce(unanswered).mockImplementation(answered);
  const { request, states } = catchUps();
  request();
  await pass(9999);
  expect(states()).toEqual([]);
  await pass(1);
  expect(states()).toEqual(["failing"]);

  await pass(1249);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  await pass(1);
  expect(states()).toEqual(["failing", "current"]);

  await pass(60_000);
  expect(states()).toEqual(["failing", "current"]);
});

it("neither resets nor raises the waits when a start ends a read", async () => {
  const { requestAfterStart } = await failTimes(3);
  pendingAnswer();
  await pass(4 * 1250);
  expect(fetchMock).toHaveBeenCalledTimes(4);

  requestAfterStart();
  await pass(1000);
  expect(fetchMock).toHaveBeenCalledTimes(5);

  await pass(8 * 1250 - 1);
  expect(fetchMock).toHaveBeenCalledTimes(5);
  await pass(1);
  expect(fetchMock).toHaveBeenCalledTimes(6);
});

it("reads again after its ordinary wait when the answer was not applied, without calling that a failure", async () => {
  fetchMock.mockImplementation(answered);
  const { request, states } = catchUps(vi.fn(() => true).mockReturnValueOnce(false));
  request();
  await pass(999);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(states()).toEqual([]);

  await pass(1);
  expect(fetchMock).toHaveBeenCalledTimes(2);

  await pass(60_000);
  expect(fetchMock).toHaveBeenCalledTimes(2);
  expect(states()).toEqual(["current"]);
});

it("repeats a failed read after longer and longer waits, for as long as it fails", async () => {
  fetchMock.mockImplementation(failed);
  const { request } = catchUps();
  request();
  await pass(0);

  for (const [index, wait] of [1, 2, 4, 8, 16, 30, 30, 30, 30, 30, 30, 30].entries()) {
    await pass(wait * 1250 - 1);
    expect(fetchMock).toHaveBeenCalledTimes(index + 1);
    await pass(1);
    expect(fetchMock).toHaveBeenCalledTimes(index + 2);
  }
});

it.each([
  ["an error status", failed],
  ["no connection", () => Promise.reject(new TypeError("Failed to fetch"))],
])("is failing after %s until an answer is applied, and then waits from the start again", async (_what, fail) => {
  fetchMock.mockImplementationOnce(fail).mockImplementationOnce(fail).mockImplementation(answered);
  const { request, states } = catchUps();
  request();
  await pass(1250);
  expect(states()).toEqual(["failing", "failing"]);
  await pass(2500);
  expect(states().at(-1)).toBe("current");
  expect(fetchMock).toHaveBeenCalledTimes(3);

  fetchMock.mockImplementationOnce(fail);
  request();
  await pass(1000);
  expect(fetchMock).toHaveBeenCalledTimes(4);
  await pass(1249);
  expect(fetchMock).toHaveBeenCalledTimes(4);
  await pass(1);
  expect(fetchMock).toHaveBeenCalledTimes(5);
});

it("applies an answer without some of the stats at once, and is failing until a complete one", async () => {
  const partial = answerOf("partial", { BASKETBALL: [], TENNIS: null });
  fetchMock
    .mockImplementationOnce(async () => Response.json(partial))
    .mockImplementationOnce(async () => Response.json(partial))
    .mockImplementation(answered);
  const { request, states, onCaughtUp } = catchUps();
  request();
  await pass(0);
  expect(onCaughtUp.mock.calls).toEqual([[partial]]);
  expect(states()).toEqual(["failing"]);

  await pass(1249);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  await pass(1);
  expect(fetchMock).toHaveBeenCalledTimes(2);
  await pass(2499);
  expect(fetchMock).toHaveBeenCalledTimes(2);
  await pass(1);
  expect(onCaughtUp).toHaveBeenLastCalledWith(answerOf("game"));
  expect(states()).toEqual(["failing", "failing", "current"]);

  await pass(60_000);
  expect(fetchMock).toHaveBeenCalledTimes(3);
});

it("reads once more, after the longer wait, when an incomplete answer meets a new request", async () => {
  const first = Promise.withResolvers<Response>();
  fetchMock.mockReturnValueOnce(first.promise).mockImplementation(answered);
  const { request, states } = catchUps();
  request();
  request();

  first.resolve(Response.json(answerOf("partial", { BASKETBALL: null })));
  await pass(1249);
  expect(states()).toEqual(["failing"]);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  await pass(60_000);

  expect(states()).toEqual(["failing", "current"]);
  expect(fetchMock).toHaveBeenCalledTimes(2);
});

it("shares the wait of a repeat with a new request", async () => {
  fetchMock.mockImplementationOnce(failed).mockImplementation(answered);
  const { request } = catchUps();
  request();
  await pass(0);

  request();
  await pass(60_000);

  expect(fetchMock).toHaveBeenCalledTimes(2);
});

async function failTimes(count: number) {
  fetchMock.mockImplementation(failed);
  const reads = catchUps();
  reads.requestAfterStart();
  await pass(0);
  for (const wait of [1, 2, 4, 8, 16].slice(0, count - 1)) await pass(wait * 1250);
  expect(fetchMock).toHaveBeenCalledTimes(count);
  return reads;
}

it("does not leave the read after a start to the long wait of a repeat, and goes on with the waits if it fails", async () => {
  const { requestAfterStart } = await failTimes(5);

  requestAfterStart();
  await pass(999);
  expect(fetchMock).toHaveBeenCalledTimes(5);
  await pass(1);
  expect(fetchMock).toHaveBeenCalledTimes(6);

  await pass(30_000 * 1.25 - 1);
  expect(fetchMock).toHaveBeenCalledTimes(6);
  await pass(1);
  expect(fetchMock).toHaveBeenCalledTimes(7);
});

it("reads once after a start whose repeat was brought forward", async () => {
  const { requestAfterStart, states } = await failTimes(5);
  fetchMock.mockImplementation(answered);

  requestAfterStart();
  await pass(60_000);

  expect(fetchMock).toHaveBeenCalledTimes(6);
  expect(states().at(-1)).toBe("current");
});

it("keeps the rest of a repeat's wait after a start when that is shorter", async () => {
  const { requestAfterStart } = await failTimes(5);
  await pass(16_000 * 1.25 - 400);

  requestAfterStart();
  await pass(399);
  expect(fetchMock).toHaveBeenCalledTimes(5);
  await pass(1);
  expect(fetchMock).toHaveBeenCalledTimes(6);
});

it("stops asking when the game is not there", async () => {
  fetchMock.mockImplementation(async () => new Response(null, { status: 404 }));
  const { request, states, onCaughtUp } = catchUps();
  request();
  await pass(0);
  expect(states()).toEqual(["gone"]);

  request();
  await pass(60_000);

  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(onCaughtUp).not.toHaveBeenCalled();
});

it("the catch-up stops when the session is refused", async () => {
  fetchMock.mockImplementation(async () => new Response(null, { status: 401 }));
  const { request, requestAfterStart, states, onCaughtUp } = catchUps();
  request();
  await pass(0);
  expect(states()).toEqual(["signedOut"]);

  request();
  requestAfterStart();
  await pass(5 * 60_000);

  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(states()).toEqual(["signedOut"]);
  expect(onCaughtUp).not.toHaveBeenCalled();
});

it("brings nothing after it was stopped, neither from a read nor from a wait", async () => {
  const answerFirst = pendingAnswer();
  const { request, stop, onCaughtUp } = catchUps();
  request();
  request();

  stop();
  answerFirst("late");
  await pass(5000);

  expect(fetchMock.mock.calls[0][1].signal.aborted).toBe(true);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(onCaughtUp).not.toHaveBeenCalled();
});

it("does not repeat a failed read after it was stopped", async () => {
  fetchMock.mockImplementation(failed);
  const { request, stop } = catchUps();
  request();
  await pass(0);

  stop();
  await pass(60_000);

  expect(fetchMock).toHaveBeenCalledTimes(1);
});

it.each([
  ["a start", "requestAfterStart", 2],
  ["leaving the page", "stop", 1],
] as const)("says nothing of a read that %s ended, and takes it for no failure", async (_what, end, reads) => {
  const onUnhandled = vi.fn();
  process.on("unhandledRejection", onUnhandled);
  fetchMock.mockImplementation(unanswered);
  const { request, states, ...actions } = catchUps();
  request();

  actions[end]();
  await pass(1000);

  expect(fetchMock.mock.calls[0][1].signal.aborted).toBe(true);
  expect(fetchMock).toHaveBeenCalledTimes(reads);
  expect(states()).toEqual([]);
  expect(console.error).not.toHaveBeenCalled();
  actions.stop();
  vi.useRealTimers();
  await new Promise((resolve) => setTimeout(resolve));
  process.off("unhandledRejection", onUnhandled);
  expect(onUnhandled).not.toHaveBeenCalled();
});
