import { revalidatePath } from "next/cache";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TypedDocument } from "@/lib/graphql/typed-document";
import { MutationErrorType } from "@/lib/graphql-result";

const fetchMock = vi.fn<typeof fetch>();

export const signedIn = { Authorization: "Bearer token" };

export function stubBackend() {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    vi.mocked(revalidatePath).mockReset();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
}

export function answerWith(body: unknown) {
  fetchMock.mockImplementation(async () => Response.json(body));
}

export function failRequest() {
  fetchMock.mockRejectedValue(new Error("Network failure"));
}

export function sentRequests() {
  return fetchMock.mock.calls.map(([, init]) => ({
    headers: init?.headers,
    ...JSON.parse(String(init?.body)),
  }));
}

export function describeMutation<TResult extends object, TVariables>(
  name: string,
  {
    call,
    document,
    answer,
    input,
    result,
    path = "/[locale]/game/[id]",
    failure,
  }: {
    call: () => Promise<unknown>;
    document: TypedDocument<TResult, TVariables>;
    answer: NoInfer<TResult>;
    input: unknown;
    result: object;
    path?: string;
    failure: string;
  },
) {
  const [field] = Object.keys(answer);

  describe(name, () => {
    it("sends its document and input, and refreshes the page", async () => {
      answerWith({ data: answer });

      expect(await call()).toStrictEqual(result);

      expect(sentRequests()).toEqual([
        expect.objectContaining({
          query: document,
          variables: { input },
          headers: expect.objectContaining(signedIn),
        }),
      ]);
      expect(revalidatePath).toHaveBeenCalledExactlyOnceWith(path, "page");
    });

    it("returns only the type and the message of an error in the union", async () => {
      answerWith({
        data: {
          [field]: { __typename: "GameReadOnlyError", message: "Closed", secret: "x" },
        },
      });

      expect(await call()).toStrictEqual({
        success: false,
        errorType: "GameReadOnlyError",
        message: "Closed",
      });
      expect(revalidatePath).not.toHaveBeenCalled();
    });

    it("fails when errors come with the data", async () => {
      answerWith({ data: answer, errors: [{ message: "Not allowed" }] });

      expect(await call()).toStrictEqual({
        success: false,
        errorType: MutationErrorType.GRAPHQL_ERROR,
        message: "Not allowed",
      });
      expect(revalidatePath).not.toHaveBeenCalled();
    });

    it("returns its own message when the request fails", async () => {
      failRequest();

      expect(await call()).toStrictEqual({
        success: false,
        errorType: MutationErrorType.UNEXPECTED_ERROR,
        message: failure,
      });
      expect(revalidatePath).not.toHaveBeenCalled();
    });
  });
}
