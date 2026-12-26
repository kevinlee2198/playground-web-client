import { createActiveCellStore, useTabIndex } from "@/components/game/stats-grid/active-cell";
import { act, renderHook } from "@testing-library/react";
import { expect, it } from "vitest";

it("tells everyone who listens to a cell", () => {
  const store = createActiveCellStore({ rowKey: "1", targetId: "assists" });
  const listen = (rowKey: string) =>
    renderHook(() => useTabIndex(store, rowKey, "assists")).result;
  const left = [listen("1"), listen("1")];
  const reached = [listen("2"), listen("2")];
  expect(left.map(({ current }) => current)).toEqual([0, 0]);

  act(() => store.set({ rowKey: "2", targetId: "assists" }));

  expect(left.map(({ current }) => current)).toEqual([-1, -1]);
  expect(reached.map(({ current }) => current)).toEqual([0, 0]);
});
