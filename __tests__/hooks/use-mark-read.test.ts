import { act, renderHook } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { useMarkRead } from "@/hooks/use-mark-read";
import type { Outcome } from "@/lib/graphql/change";

type Marked = Outcome<unknown, unknown>;

const WORKED: Marked = { kind: "worked", data: {} };

const mark = vi.fn<(upTo: string) => Promise<Marked>>();

it("sends one at a time and then only the newest", async () => {
  const first = Promise.withResolvers<Marked>();
  mark.mockResolvedValue(WORKED).mockReturnValueOnce(first.promise);
  const { result } = renderHook(() => useMarkRead(mark));

  act(() => {
    for (const upTo of ["1", "2", "3"]) void result.current(upTo);
  });
  expect(mark.mock.calls).toEqual([["1"]]);

  await act(async () => first.resolve(WORKED));
  expect(mark.mock.calls).toEqual([["1"], ["3"]]);
});
