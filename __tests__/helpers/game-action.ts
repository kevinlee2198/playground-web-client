import { refresh } from "next/cache";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Outcome, Owner } from "@/lib/graphql/change";
import type { TypedDocument } from "@/lib/graphql/typed-document";

const fetchMock = vi.fn<typeof fetch>();

const signedIn = { Authorization: "Bearer token" };

export function stubBackend() {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
}

export function answerWith(body: unknown) {
  fetchMock.mockImplementation(async () => Response.json(body));
}

export function answerEachWith(...bodies: (object | null)[]) {
  for (const body of bodies) {
    fetchMock.mockImplementationOnce(async () =>
      body ? Response.json(body) : new Response(null, { status: 500 }),
    );
  }
}

function failRequest() {
  fetchMock.mockRejectedValue(new Error("Network failure"));
}

export function sentRequests() {
  return fetchMock.mock.calls.map(([, init]) => ({
    headers: init?.headers,
    ...JSON.parse(String(init?.body)),
  }));
}

export function describeChange<TResult extends object, TVariables>(
  name: string,
  {
    call,
    document,
    answer,
    input,
    variables = { input },
    refreshes = true,
    checksInput = false,
  }: {
    call: (owner: Owner) => Promise<Outcome<unknown, unknown>>;
    document: TypedDocument<TResult, TVariables>;
    answer: NoInfer<TResult>;
    input?: unknown;
    variables?: object;
    refreshes?: boolean;
    checksInput?: boolean;
  },
) {
  const [[field, response]] = Object.entries(answer);

  describe(name, () => {
    const onSuccess = refreshes ? "refreshes the page" : "leaves the page alone";

    it(`sends its document and input for the page's person only, and ${onSuccess}`, async () => {
      answerWith({ data: answer });

      expect(await call("another person")).toStrictEqual({ kind: "differentPerson" });
      expect(await call("subject")).toStrictEqual({ kind: "worked", data: response });

      expect(sentRequests()).toEqual([
        expect.objectContaining({
          query: document,
          variables,
          headers: expect.objectContaining(signedIn),
        }),
      ]);
      expect(refresh).toHaveBeenCalledTimes(refreshes ? 1 : 0);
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
