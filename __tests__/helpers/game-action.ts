import { refresh, revalidatePath } from "next/cache";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Outcome, Owner } from "@/lib/graphql/change";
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
    failure,
  }: {
    call: () => Promise<unknown>;
    document: TypedDocument<TResult, TVariables>;
    answer: NoInfer<TResult>;
    input: unknown;
    result: object;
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
      expect(revalidatePath).toHaveBeenCalledExactlyOnceWith(
        "/[locale]/game/[id]",
        "page",
      );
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

export function describeChange<TResult extends object, TVariables>(
  name: string,
  {
    call,
    document,
    answer,
    input,
    refreshes = true,
    checksInput = false,
  }: {
    call: (owner: Owner) => Promise<Outcome<unknown, unknown>>;
    document: TypedDocument<TResult, TVariables>;
    answer: NoInfer<TResult>;
    input: unknown;
    refreshes?: boolean;
    checksInput?: boolean;
  },
) {
  const [[field, response]] = Object.entries(answer);

  describe(name, () => {
    const onSuccess = refreshes ? "refreshes the page" : "leaves the page alone";

    it(`sends its document and input, and ${onSuccess}`, async () => {
      answerWith({ data: answer });

      expect(await call("subject")).toStrictEqual({ kind: "worked", data: response });

      expect(sentRequests()).toEqual([
        expect.objectContaining({
          query: document,
          variables: { input },
          headers: expect.objectContaining(signedIn),
        }),
      ]);
      expect(refresh).toHaveBeenCalledTimes(refreshes ? 1 : 0);
      expect(revalidatePath).not.toHaveBeenCalled();
    });

    it("refreshes the page once when it is refused", async () => {
      vi.spyOn(console, "warn").mockImplementation(() => {});
      const error = { __typename: "RefusedError", reference: "reference-1" };
      answerWith({ data: { [field]: error } });

      expect(await call("subject")).toStrictEqual({ kind: "refused", error });
      expect(refresh).toHaveBeenCalledOnce();
    });

    if (checksInput) {
      it("returns only the type and the reference of an input error, and leaves the page alone", async () => {
        vi.spyOn(console, "warn").mockImplementation(() => {});
        const error = { __typename: "InputError", reference: "reference-1" };
        answerWith({ data: { [field]: error } });

        expect(await call("subject")).toStrictEqual({ kind: "refused", error });
        expect(refresh).not.toHaveBeenCalled();
      });
    }

    it("leaves the page alone when the request fails", async () => {
      failRequest();

      expect(await call("subject")).toStrictEqual({ kind: "failed" });
      expect(refresh).not.toHaveBeenCalled();
    });
  });
}
