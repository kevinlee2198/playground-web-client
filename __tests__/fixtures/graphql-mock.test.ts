import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TypedDocument } from "@/lib/graphql/typed-document";
import {
  answer,
  answerGraphQL,
  type FetchHandler,
  trackAnswers,
} from "../../tests/fixtures/graphql-mock";

type NoVariables = { [key: string]: never };

const GameDocument = "query Game($id:ID!){game(id:$id){id}}" as TypedDocument<
  { game: { id: string } | null },
  { id: string }
>;
const MeDocument = "query Me{me{id}}" as TypedDocument<{ me: { id: string } }, NoVariables>;

function graphQLRequest(body: object) {
  return new Request("http://backend.test/graphql", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

const askForGame = () =>
  graphQLRequest({ query: GameDocument, operationName: "Game", variables: { id: "7" } });
const askForMe = () => graphQLRequest({ query: MeDocument, operationName: "Me" });
const askOldStyle = () => graphQLRequest({ query: "query { me { id } }" });

const answerGame = (options?: { optional: boolean }) =>
  answer(GameDocument, ({ id }) => ({ data: { game: { id } } }), options);

const bodyOf = async (handler: FetchHandler, request: Request) => {
  const response = await handler(request);
  return response instanceof Response ? response.json() : response;
};

describe("answer", () => {
  it("answers its own operation with the variables", async () => {
    expect(await bodyOf(answerGame(), askForGame())).toEqual({ data: { game: { id: "7" } } });
  });

  it("leaves every other request alone", async () => {
    const resolve = vi.fn(() => ({ data: { game: null } }));
    const handler = answer(GameDocument, resolve);

    expect(await handler(askForMe())).toBeUndefined();
    expect(await handler(askOldStyle())).toBeUndefined();
    expect(await handler(new Request("http://backend.test/graphql"))).toBeUndefined();
    expect(resolve).not.toHaveBeenCalled();
  });
});

describe("answerGraphQL", () => {
  it("answers old-style requests and never a typed one", async () => {
    const handler = answerGraphQL(({ field }) => ({ data: { asked: field } }));

    expect(await bodyOf(handler, askOldStyle())).toEqual({ data: { asked: "me" } });
    expect(await handler(askForMe())).toBeUndefined();
  });
});

describe("trackAnswers", () => {
  const all = { ignoreUnused: false };
  let answers: ReturnType<typeof trackAnswers>;

  beforeEach(() => {
    answers = trackAnswers();
  });

  it("reports nothing for answers that were used or are optional", async () => {
    const used = answerGame();
    answers.track(used);
    answers.track(answerGame({ optional: true }));
    answers.track(answerGraphQL(() => undefined));
    await used(askForGame());

    expect(answers.problems(all)).toEqual([]);
  });

  it("refuses a typed request nobody answered and names it once", async () => {
    const response = await answers.refuseUnanswered(askForGame());
    await answers.refuseUnanswered(askForGame());

    expect(response).toMatchObject({ status: 500 });
    expect(answers.problems(all)).toEqual(["No answer for Game"]);
  });

  it("does not refuse an old-style request", async () => {
    expect(await answers.refuseUnanswered(askOldStyle())).toBeUndefined();
    expect(answers.problems(all)).toEqual([]);
  });

  it("reports an answer nobody asked for, unless the test already failed", async () => {
    const handler = answerGame();
    answers.track(handler);
    await handler(askForMe());

    expect(answers.problems(all)).toEqual(["Unused answer for Game"]);
    expect(answers.problems({ ignoreUnused: true })).toEqual([]);
  });

  it("reports an answer that throws, even an optional one", async () => {
    const handler = answer(
      GameDocument,
      async () => {
        throw new Error("broken mock");
      },
      { optional: true },
    );
    answers.track(handler);

    expect(await handler(askForGame())).toMatchObject({ status: 500 });
    expect(answers.problems({ ignoreUnused: true })).toEqual([
      "The answer for Game threw Error: broken mock",
    ]);
  });
});
