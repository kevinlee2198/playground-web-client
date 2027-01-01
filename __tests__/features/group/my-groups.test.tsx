import { fireEvent, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import type { readMyGroups as ReadMyGroups } from "@/features/group/reads/read-my-groups";
import { mockMyGroups } from "../../../tests/fixtures/mock-data/group-page";
import { renderWithMessages } from "../../helpers/render-with-messages";

const { readMyGroups } = vi.hoisted(() => ({ readMyGroups: vi.fn<typeof ReadMyGroups>() }));

vi.mock("@/features/group/reads/read-my-groups", () => ({ readMyGroups }));
vi.mock("@/i18n/navigation", () => ({
  Link: (props: React.ComponentProps<"a">) => <a {...props} />,
}));

import { MyGroups } from "@/features/group/my-groups";

it("leads to each group, with its sport, and says which one is closed", () => {
  renderWithMessages(
    <MyGroups
      firstPage={mockMyGroups([
        {},
        { id: "8", name: "Friends", sportType: null },
        { id: "9", name: "Old Hoops", status: "ARCHIVED" },
      ])}
    />,
  );

  const links = screen.getAllByRole("link");
  expect(links[0]).toHaveAttribute("href", "/group/group-1");
  expect(links[0]).toHaveAccessibleName("Tuesday Hoops Basketball");
  expect(links[1]).toHaveAccessibleName("Friends");
  expect(links[2]).toHaveAccessibleName("Old Hoops Basketball · Closed");
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
});

it("adds the next groups when asked", async () => {
  readMyGroups.mockResolvedValue({
    kind: "loaded",
    data: mockMyGroups([{ id: "8", name: "Friends" }]),
  });
  renderWithMessages(<MyGroups firstPage={mockMyGroups([{}], "cursor-20")} />);
  fireEvent.click(screen.getByRole("button", { name: "Load More" }));

  await waitFor(() => expect(screen.getAllByRole("link")).toHaveLength(2));
  expect(readMyGroups).toHaveBeenCalledExactlyOnceWith({ after: "cursor-20" });
});
