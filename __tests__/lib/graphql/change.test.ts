import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { mockReadToken, mockFetch } = vi.hoisted(() => ({
  mockReadToken: vi.fn(),
  mockFetch: vi.fn(),
}));

vi.mock("@/lib/env", () => ({ env: { API_SERVER_URL: "http://backend.test" } }));
vi.mock("@/lib/auth", () => ({ rememberSessionEnd: async () => {} }));
vi.mock("@/lib/graphql/access-token", () => ({
  readToken: mockReadToken,
  currentCookieHeaders: async () => new Headers(),
  SignedOutError: class extends Error {},
}));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));

import { refresh } from "next/cache";
import { change } from "@/lib/graphql/change";
import type { TypedDocument } from "@/lib/graphql/typed-document";
import { SIGNED_IN } from "../../helpers/token-results";

type Added = { __typename: "AddLinkResponse"; link: { id: string } | null };
type Refused = { __typename: "RefusedError"; reference: string };
type Variables = { url: string };

const AddLinkDocument =
  "mutation AddLink($url:String!){addLink(url:$url){__typename}}" as TypedDocument<
    {
      addLink:
        | Added
        | Refused
        | { __typename: "InputError"; reference: string }
        | { __typename: "RateLimitedError"; reference: string };
    },
    Variables
  >;
const UnconvertedDocument = AddLinkDocument as string as TypedDocument<
  { addLink: Added | Refused | { __typename: "GameNotFoundError"; reference: string } },
  Variables
>;
const WithoutReferenceDocument = AddLinkDocument as string as TypedDocument<
  { addLink: Added | { __typename: "RefusedError" } },
  Variables
>;

const WithMessageDocument = AddLinkDocument as string as TypedDocument<
  { addLink: Added | (Refused & { message: string }) },
  Variables
>;

const added = { __typename: "AddLinkResponse", link: { id: "1" } };
const addLink = (owner: string | null = "subject") =>
  change(owner, AddLinkDocument, { url: "https://a.test" });

function graphQLError(classification: string) {
  return { message: "boom", path: ["addLink"], extensions: { classification } };
}

function answerWith(member: object | null, ...errors: object[]) {
  const data = member && { addLink: member };
  mockFetch.mockResolvedValue(Response.json(errors.length ? { data, errors } : { data }));
}

beforeEach(() => {
  vi.stubGlobal("fetch", mockFetch);
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  mockReadToken.mockResolvedValue(SIGNED_IN);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("change", () => {
  it("sends the mutation for the owner and returns the success", async () => {
    answerWith(added);

    expect(await addLink()).toEqual({ kind: "worked", data: added });

    const [, { headers, body }] = mockFetch.mock.calls[0];
    expect(headers).toMatchObject({ Authorization: "Bearer token" });
    expect(JSON.parse(body)).toEqual({
      query: AddLinkDocument,
      operationName: "AddLink",
      variables: { url: "https://a.test" },
    });
    expect(refresh).not.toHaveBeenCalled();
    expect(console.warn).not.toHaveBeenCalled();
  });

  it("has worked although a part of the answer did not load, and logs the errors", async () => {
    const partly = { ...added, link: null };
    const error = graphQLError("UNAUTHORIZED");
    answerWith(partly, error);

    expect(await addLink()).toEqual({ kind: "worked", data: partly });
    expect(console.error).toHaveBeenCalledWith("GraphQL errors in AddLink:", ["UNAUTHORIZED"]);
  });

  it("brings the page up to date when it is refused, and logs the reference once", async () => {
    const error = { __typename: "RefusedError", reference: "reference-1" };
    answerWith(error);

    expect(await addLink()).toEqual({ kind: "refused", error });
    expect(refresh).toHaveBeenCalledOnce();
    expect(console.warn).toHaveBeenCalledExactlyOnceWith(
      "GraphQL request AddLink: RefusedError (reference-1)",
    );
  });

  it.each(["InputError", "RateLimitedError"])("leaves the page alone for %s", async (type) => {
    const error = { __typename: type, reference: "reference-1" };
    answerWith(error);

    expect(await addLink()).toEqual({ kind: "refused", error });
    expect(refresh).not.toHaveBeenCalled();
    expect(console.warn).toHaveBeenCalledExactlyOnceWith(
      `GraphQL request AddLink: ${type} (reference-1)`,
    );
  });

  it.each([
    ["UNAUTHORIZED", "signIn"],
    ["INTERNAL_ERROR", "failed"],
  ])("without a result and with the error %s is %s", async (classification, kind) => {
    answerWith(null, graphQLError(classification));

    expect(await addLink()).toEqual({ kind });
    expect(refresh).not.toHaveBeenCalled();
  });

  it.each<[string, () => void]>([
    ["the server fails", () => mockFetch.mockResolvedValue(new Response(null, { status: 500 }))],
    ["the connection is lost", () => mockFetch.mockRejectedValue(new TypeError("fetch failed"))],
    [
      "the server does not accept the request",
      () =>
        mockFetch.mockResolvedValue(
          Response.json({ errors: [graphQLError("ValidationError")] }, { status: 400 }),
        ),
    ],
    ["the token is unavailable", () => mockReadToken.mockResolvedValue({ kind: "unavailable" })],
  ])("has failed when %s, and leaves the page alone", async (_name, arrange) => {
    arrange();

    expect(await addLink()).toEqual({ kind: "failed" });
    expect(refresh).not.toHaveBeenCalled();
  });

  it("sends nothing for a page without a person", async () => {
    expect(await addLink(null)).toEqual({ kind: "signIn" });
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it.each([{ kind: "noSession" }, { kind: "refused", session: "session" }])(
    "asks to sign in when the token says $kind",
    async (result) => {
      mockReadToken.mockResolvedValue(result);

      expect(await addLink()).toEqual({ kind: "signIn" });
      expect(mockFetch).not.toHaveBeenCalled();
    },
  );

  it("sends nothing when a different person is signed in", async () => {
    expect(await addLink("someone-else")).toEqual({ kind: "differentPerson" });
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("types the success and the errors, and checks the document and the variables", () => {
    const use = async () => {
      const outcome = await addLink();
      if (outcome.kind === "worked") outcome.data.link?.id satisfies string | undefined;
      if (outcome.kind === "refused") {
        outcome.error.__typename satisfies "RefusedError" | "InputError" | "RateLimitedError";
        outcome.error.reference satisfies string;
      }
      // @ts-expect-error the union still has another error
      void change("subject", UnconvertedDocument, { url: "" });
      // @ts-expect-error the error was selected without its reference
      void change("subject", WithoutReferenceDocument, { url: "" });
      // @ts-expect-error the server's message was selected
      void change("subject", WithMessageDocument, { url: "" });
      // @ts-expect-error the variables are missing
      void change("subject", AddLinkDocument);
      // @ts-expect-error a url is text
      void change("subject", AddLinkDocument, { url: 1 });
    };
    expect(use).toBeTypeOf("function");
  });
});
